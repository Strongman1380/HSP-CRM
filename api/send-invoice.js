const ADMIN_EMAIL = 'bhinrichs1380@gmail.com';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseAmount(value) {
  const amount = Number.parseFloat(value);
  return Number.isFinite(amount) ? amount : 0;
}

function formatMoneyLabel(value) {
  return parseAmount(value).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

function getItemAmount(item) {
  const rate = parseAmount(item?.rate);

  if (item?.isHourly) {
    const hours = parseAmount(item?.hours);
    const minutes = parseAmount(item?.minutes);
    return (hours + minutes / 60) * rate;
  }

  return parseAmount(item?.qty || 1) * rate;
}

function getItemBreakdown(item) {
  if (item?.isHourly) {
    const hours = parseAmount(item?.hours);
    const minutes = parseAmount(item?.minutes);
    const parts = [];

    if (hours) parts.push(`${hours}h`);
    if (minutes) parts.push(`${minutes}m`);
    if (!parts.length) parts.push('0h');

    return `${parts.join(' ')} @ ${formatMoneyLabel(item?.rate)}/hr`;
  }

  return `${parseAmount(item?.qty || 1)} x ${formatMoneyLabel(item?.rate)}`;
}

function buildCheckoutLineItems(invoice) {
  const invoiceNumber = String(invoice?.invoiceNumber || '').trim();
  const clientName = String(invoice?.clientName || '').trim();
  const items = Array.isArray(invoice?.items) ? invoice.items : [];
  const lineItems = [];

  for (const item of items) {
    const unitAmount = Math.round(getItemAmount(item) * 100);
    if (unitAmount <= 0) continue;

    const detailParts = [getItemBreakdown(item)];
    const dueDate = invoice?.dueDate || invoice?.issueDate;
    if (dueDate) detailParts.push(`Due: ${dueDate}`);

    lineItems.push({
      name: String(item?.description || 'Invoice item').trim() || 'Invoice item',
      description: detailParts.join(' • '),
      unitAmount,
    });
  }

  const taxAmount = Math.round(parseAmount(invoice?.tax) * 100);
  if (taxAmount > 0) {
    const taxLabel = parseAmount(invoice?.taxPct) > 0
      ? `Sales tax (${parseAmount(invoice.taxPct)}%)`
      : 'Sales tax';

    lineItems.push({
      name: taxLabel,
      description: invoiceNumber ? `Invoice ${invoiceNumber}` : 'Invoice tax',
      unitAmount: taxAmount,
    });
  }

  if (lineItems.length > 0) return lineItems;

  return [{
    name: invoiceNumber
      ? `Invoice ${invoiceNumber} - Hinrichs Specialty Services`
      : 'Custom invoice - Hinrichs Specialty Services',
    description: clientName || 'Custom payment request',
    unitAmount: Math.round(parseAmount(invoice?.total) * 100),
  }];
}

async function verifyAdmin(req) {
  const apiKey = process.env.FIREBASE_WEB_API_KEY || process.env.VITE_FIREBASE_API_KEY;
  const authHeader = req.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

  if (!apiKey) return { ok: true, warning: 'Firebase API key not configured; admin verification skipped' };
  if (!idToken) return { ok: false, status: 401, error: 'Missing admin authorization' };

  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });

  if (!response.ok) return { ok: false, status: 401, error: 'Invalid admin authorization' };

  const data = await response.json();
  const user = data.users?.[0];
  if (user?.email !== ADMIN_EMAIL) return { ok: false, status: 403, error: 'Admin access required' };

  return { ok: true };
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', process.env.ALLOWED_ORIGIN || '*');
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const admin = await verifyAdmin(req);
  if (!admin.ok) return res.status(admin.status).json({ error: admin.error });

  const stripeKey = process.env.STRIPE_SECRET_KEY;

  if (!stripeKey) return res.status(500).json({ error: 'STRIPE_SECRET_KEY not configured' });

  const { invoice, deliveryMode = 'email' } = req.body || {};
  const shouldEmailInvoice = deliveryMode !== 'link';
  if (!invoice) return res.status(400).json({ error: 'Invoice data required' });

  const {
    invoiceNumber, clientName, clientEmail,
    items, total, subtotal, tax, taxPct,
    dueDate, issueDate, notes,
  } = invoice;

  if (!total || total <= 0) return res.status(400).json({ error: 'Invoice total must be greater than $0' });

  // ── 1. Create Stripe Checkout Session ─────────────────────────────────────────
  const successUrl = process.env.PAYMENT_SUCCESS_URL || 'https://hinrichsspecialtyservices.com/?payment=success';
  const cancelUrl  = process.env.PAYMENT_CANCEL_URL  || 'https://hinrichsspecialtyservices.com/';

  const stripeParams = new URLSearchParams();
  stripeParams.set('payment_method_types[]', 'card');
  stripeParams.set('mode', 'payment');
  stripeParams.set('success_url', successUrl);
  stripeParams.set('cancel_url', cancelUrl);
  stripeParams.set('invoice_creation[enabled]', 'true');
  stripeParams.set('metadata[invoiceNumber]', invoiceNumber || '');
  stripeParams.set('metadata[clientName]', clientName || '');

  if (clientEmail) {
    stripeParams.set('customer_email', clientEmail);
    stripeParams.set('metadata[clientEmail]', clientEmail);
  }

  buildCheckoutLineItems(invoice).forEach((lineItem, index) => {
    stripeParams.set(`line_items[${index}][price_data][currency]`, 'usd');
    stripeParams.set(`line_items[${index}][price_data][product_data][name]`, lineItem.name);
    stripeParams.set(`line_items[${index}][price_data][product_data][description]`, lineItem.description);
    stripeParams.set(`line_items[${index}][price_data][unit_amount]`, String(lineItem.unitAmount));
    stripeParams.set(`line_items[${index}][quantity]`, '1');
  });

  let sessionUrl;
  let sessionId;
  try {
    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: stripeParams.toString(),
    });

    if (!stripeRes.ok) {
      const err = await stripeRes.json();
      console.error('[send-invoice] Stripe error:', err);
      return res.status(502).json({ error: err.error?.message || 'Failed to create payment session' });
    }

    const session = await stripeRes.json();
    sessionUrl = session.url;
    sessionId = session.id;
  } catch (err) {
    console.error('[send-invoice] Stripe fetch error:', err);
    return res.status(502).json({ error: 'Could not connect to Stripe' });
  }

  // ── 2. Build HTML Email ────────────────────────────────────────────────────────
  const fmt = (n) =>
    Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

  const lineRows = (items || []).map((item) => {
    let qtyDisplay, rateDisplay, amount;
    if (item.isHourly) {
      const h = parseFloat(item.hours) || 0;
      const m = parseFloat(item.minutes) || 0;
      const parts = [];
      if (h) parts.push(`${h}h`);
      if (m) parts.push(`${m}m`);
      if (!parts.length) parts.push('0h');
      qtyDisplay   = parts.join(' ');
      rateDisplay  = `${fmt(item.rate)}/hr`;
      amount       = (h + m / 60) * (parseFloat(item.rate) || 0);
    } else {
      qtyDisplay  = item.qty || 1;
      rateDisplay = fmt(item.rate);
      amount      = (parseFloat(item.qty) || 0) * (parseFloat(item.rate) || 0);
    }
    return `
      <tr>
        <td style="padding:11px 16px;border-bottom:1px solid #f1f5f9;color:#334155;font-size:14px;line-height:1.4">
          ${escapeHtml(item.description)}
        </td>
        <td style="padding:11px 16px;border-bottom:1px solid #f1f5f9;color:#64748b;font-size:13px;text-align:right;white-space:nowrap">
          ${escapeHtml(qtyDisplay)} &times; ${escapeHtml(rateDisplay)}
        </td>
        <td style="padding:11px 16px;border-bottom:1px solid #f1f5f9;font-size:14px;font-weight:600;color:#0f172a;text-align:right;white-space:nowrap">
          ${fmt(amount)}
        </td>
      </tr>`;
  }).join('');

  const taxRow = parseFloat(taxPct) > 0
    ? `<tr>
        <td colspan="2" style="padding:5px 16px;color:#64748b;font-size:13px;text-align:right">Tax (${taxPct}%)</td>
        <td style="padding:5px 16px;color:#64748b;font-size:13px;text-align:right;white-space:nowrap">${fmt(tax)}</td>
       </tr>`
    : '';

  const notesSection = notes
    ? `<tr><td colspan="3" style="padding:0 0 24px">
        <div style="background:#f8fafc;border-radius:10px;padding:16px 20px;border-left:3px solid #e2e8f0">
          <p style="margin:0 0 5px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#94a3b8">Notes / Terms</p>
          <p style="margin:0;font-size:13px;color:#475569;line-height:1.6">${escapeHtml(notes)}</p>
        </div>
       </td></tr>`
    : '';

  const emailHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Invoice ${escapeHtml(invoiceNumber)}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif">

  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:32px 16px">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08)">

        <!-- ── Header ── -->
        <tr>
          <td style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);padding:32px 40px;text-align:center">
            <p style="margin:0;font-size:24px;font-weight:800;color:#ffffff;letter-spacing:-0.5px">Hinrichs Specialty Services</p>
            <p style="margin:8px 0 0;font-size:13px;color:#94a3b8">bhinrichs1380@gmail.com &nbsp;·&nbsp; (402) 759-2210 &nbsp;·&nbsp; hinrichsspecialtyservices.com</p>
          </td>
        </tr>

        <!-- ── Invoice Badge ── -->
        <tr>
          <td style="background:#f59e0b;padding:18px 40px">
            <table width="100%" cellpadding="0" cellspacing="0">
              <tr>
                <td>
                  <p style="margin:0;font-size:22px;font-weight:800;color:#ffffff;letter-spacing:1px">INVOICE</p>
                  <p style="margin:3px 0 0;font-size:13px;color:#fffbeb;opacity:0.9">${escapeHtml(invoiceNumber)}</p>
                </td>
                <td align="right">
                  <p style="margin:0;font-size:12px;color:#fef3c7;text-transform:uppercase;letter-spacing:0.5px">Due Date</p>
                  <p style="margin:4px 0 0;font-size:15px;font-weight:700;color:#ffffff">${escapeHtml(dueDate || 'On Receipt')}</p>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- ── Bill To ── -->
        <tr>
          <td style="padding:28px 40px 20px">
            <p style="margin:0 0 4px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#94a3b8">Bill To</p>
            <p style="margin:0;font-size:20px;font-weight:700;color:#0f172a">${escapeHtml(clientName)}</p>
            <p style="margin:4px 0 0;font-size:14px;color:#64748b">${escapeHtml(clientEmail)}</p>
            ${issueDate ? `<p style="margin:6px 0 0;font-size:12px;color:#94a3b8">Issued: ${escapeHtml(issueDate)}</p>` : ''}
          </td>
        </tr>

        <!-- ── Line Items ── -->
        <tr>
          <td style="padding:0 40px">
            <table width="100%" cellpadding="0" cellspacing="0" style="border-radius:10px;overflow:hidden;border:1px solid #e2e8f0">
              <thead>
                <tr style="background:#f8fafc">
                  <th style="padding:10px 16px;text-align:left;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#64748b">Description</th>
                  <th style="padding:10px 16px;text-align:right;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#64748b">Qty / Rate</th>
                  <th style="padding:10px 16px;text-align:right;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#64748b">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${lineRows}
              </tbody>
              <tfoot style="background:#f8fafc">
                <tr>
                  <td colspan="2" style="padding:8px 16px;color:#64748b;font-size:13px;text-align:right">Subtotal</td>
                  <td style="padding:8px 16px;color:#64748b;font-size:13px;text-align:right;white-space:nowrap">${fmt(subtotal)}</td>
                </tr>
                ${taxRow}
                <tr style="border-top:2px solid #e2e8f0">
                  <td colspan="2" style="padding:12px 16px;color:#0f172a;font-size:17px;font-weight:800;text-align:right">Total Due</td>
                  <td style="padding:12px 16px;color:#d97706;font-size:17px;font-weight:800;text-align:right;white-space:nowrap">${fmt(total)}</td>
                </tr>
              </tfoot>
            </table>
          </td>
        </tr>

        <!-- ── Notes ── -->
        ${notesSection ? `<tr><td style="padding:20px 40px 0"><table width="100%" cellpadding="0" cellspacing="0">${notesSection}</table></td></tr>` : ''}

        <!-- ── Pay Button ── -->
        <tr>
          <td style="padding:32px 40px;text-align:center">
            <a href="${escapeHtml(sessionUrl)}"
               style="display:inline-block;background:linear-gradient(135deg,#f59e0b,#d97706);color:#ffffff;font-size:18px;font-weight:800;padding:18px 52px;border-radius:12px;text-decoration:none;letter-spacing:0.2px">
              Pay Invoice ${fmt(total)} &rarr;
            </a>
            <p style="margin:14px 0 0;font-size:12px;color:#94a3b8">
              Secure payment powered by Stripe &nbsp;·&nbsp; All major cards accepted
            </p>
          </td>
        </tr>

        <!-- ── Footer ── -->
        <tr>
          <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:20px 40px;text-align:center">
            <p style="margin:0;font-size:13px;color:#64748b">
              Questions? Reply to this email or call <strong>(402) 759-2210</strong>
            </p>
            <p style="margin:6px 0 0;font-size:12px;color:#94a3b8">
              &copy; ${new Date().getFullYear()} Hinrichs Specialty Services. Thank you for your business.
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;

  if (!shouldEmailInvoice) {
    return res.json({ success: true, sessionUrl, sessionId });
  }

  return res.json({
    success: true,
    sessionUrl,
    sessionId,
    emailHtml,
    warning: 'Copy the HTML and payment link to send the invoice manually',
  });
};
