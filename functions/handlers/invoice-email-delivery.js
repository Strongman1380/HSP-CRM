const { createHash } = require('node:crypto');

function fail(message, status) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

const emailPattern = /^[a-z0-9._+'-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
const fields = ['version', 'invoiceNumber', 'clientName', 'clientEmail', 'issueDate', 'dueDate', 'items', 'subtotal', 'discount', 'tax', 'taxPct', 'total', 'amountPaid', 'balanceDue', 'creditAmount', 'notes', 'paymentOptions', 'status', 'accountingVersion', 'reconciliationRequired'];

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  return value ?? null;
}

function invoiceFingerprint(invoice) {
  return JSON.stringify(fields.map(field => stable(invoice[field])));
}

async function deliverInvoiceEmail({ db, invoiceId, invoice, actor, subject, html, text, sender, apiKey, fetchImpl, requestId, confirmRepeat = false, expectedAcceptedAttemptId, confirmRetry = false, expectedRejectedAttemptId }) {
  if (typeof apiKey !== 'string' || !apiKey.trim() || typeof sender !== 'string' || !emailPattern.test(sender) || typeof fetchImpl !== 'function') {
    fail('Invoice email is not configured. Check the provider key and verified sender.', 503);
  }
  if (!db || !actor || typeof actor.uid !== 'string' || !actor.uid || !/^[\w-]{1,200}$/.test(invoiceId || '') || !/^[\w-]{16,200}$/.test(requestId || '') ||
      !invoice || !Number.isSafeInteger(invoice.version) || invoice.version < 0 ||
      !emailPattern.test(String(invoice.clientEmail || '')) ||
      typeof subject !== 'string' || !subject.trim() || typeof html !== 'string' || !html.trim() || typeof text !== 'string' || !text.trim()) {
    fail('A valid invoice, recipient, and message are required.', 400);
  }

  const key = createHash('sha256').update(`${invoiceId}\0${invoice.version}\0${requestId}`).digest('hex');
  const requestHash = createHash('sha256').update(JSON.stringify([invoiceFingerprint(invoice), subject, html, text, sender])).digest('hex');
  const invoiceRef = db.collection('invoices').doc(invoiceId);
  const deliveryRef = db.collection('_invoiceEmailDeliveries').doc(key);
  const lockKey = createHash('sha256').update(invoiceId).digest('hex');
  const lockRef = db.collection('_invoiceEmailLocks').doc(lockKey);
  const reservation = await db.runTransaction(async transaction => {
    const current = await transaction.get(invoiceRef);
    const existing = await transaction.get(deliveryRef);
    const lock = await transaction.get(lockRef);
    if (existing.exists) {
      if (existing.data().requestHash !== requestHash) fail('This request does not match its previous email attempt.', 409);
      return { status: existing.data().status, duplicate: true };
    }
    const saved = current.data();
    if (!current.exists || !saved || saved.archivedAt || saved.accountingVersion !== 2 || saved.reconciliationRequired === true ||
        !Number.isFinite(Number(saved.total)) || Number(saved.total) <= 0 || invoiceFingerprint(saved) !== invoiceFingerprint(invoice)) {
      fail('Invoice changed or is not available. Reload it before sending.', 409);
    }
    let previousAttemptId = '';
    let previousStatus = '';
    if (lock.exists) {
      const previous = lock.data();
      const previousVersion = previous?.invoiceVersion;
      if (!Number.isSafeInteger(previousVersion) || previousVersion > invoice.version || !/^[a-f0-9]{64}$/.test(previous?.deliveryKey || '')) return { status: 'unknown', duplicate: true };
      if (['reserved', 'unknown'].includes(previous.status)) return { status: previous.status, duplicate: true, previousVersion };
      if (previous.status === 'accepted' && (confirmRepeat !== true || expectedAcceptedAttemptId !== previous.deliveryKey)) {
        return { status: 'confirmation_required', duplicate: false, previousVersion, previousAttemptId: previous.deliveryKey };
      }
      if (previous.status === 'rejected' && (confirmRetry !== true || expectedRejectedAttemptId !== previous.deliveryKey)) {
        return { status: 'retry_confirmation_required', duplicate: false, previousVersion, previousAttemptId: previous.deliveryKey };
      }
      if (!['accepted', 'rejected'].includes(previous.status)) return { status: 'unknown', duplicate: true, previousVersion };
      previousAttemptId = previous.deliveryKey;
      previousStatus = previous.status;
    }
    transaction.create(deliveryRef, {
      invoiceId, invoiceVersion: invoice.version, actorUid: actor.uid, requestHash,
      ...(previousAttemptId ? { previousAttemptId, previousStatus } : {}),
      status: 'reserved', createdAt: new Date(),
    });
    transaction.set(lockRef, { invoiceId, invoiceVersion: invoice.version, deliveryKey: key, status: 'reserved', updatedAt: new Date() });
    return null;
  });
  if (reservation) return reservation;

  let status = 'unknown';
  try {
    const response = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': `hsst-invoice-${key}` },
      body: JSON.stringify({ from: sender, to: [invoice.clientEmail], subject, html, text }),
      signal: AbortSignal.timeout(20000),
    });
    if (response.ok) status = 'accepted';
    else if ([400, 401, 403, 404, 422].includes(response.status)) status = 'rejected';
  } catch {
    // A timeout or network failure cannot prove whether the provider accepted the request.
  }

  try {
    await db.runTransaction(async transaction => {
      const delivery = await transaction.get(deliveryRef);
      const lock = await transaction.get(lockRef);
      if (!delivery.exists || delivery.data().status !== 'reserved' || !lock.exists || lock.data().deliveryKey !== key || lock.data().status !== 'reserved') {
        throw new Error('Invoice email reservation changed.');
      }
      transaction.update(deliveryRef, { status, updatedAt: new Date() });
      transaction.update(lockRef, { status, updatedAt: new Date() });
    });
  } catch {
    // The reservation remains a permanent no-retry guard when the outcome cannot be recorded.
    return { status: 'unknown', duplicate: false };
  }
  return { status, duplicate: false };
}

module.exports = { deliverInvoiceEmail };
