const ADMIN_EMAIL = 'bhinrichs1380@gmail.com';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

function textToHtml(body) {
  return escapeHtml(body)
    .split(/\n{2,}/)
    .map((paragraph) => `<p style="margin:0 0 16px;line-height:1.6">${paragraph.replace(/\n/g, '<br>')}</p>`)
    .join('');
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

  if (!process.env.SENDGRID_API_KEY) {
    return res.status(500).json({ error: 'SENDGRID_API_KEY not configured' });
  }

  const { subject, body, recipients } = req.body || {};
  const cleanSubject = String(subject || '').trim();
  const cleanBody = String(body || '').trim();
  const cleanRecipients = Array.isArray(recipients)
    ? recipients
        .map((recipient) => ({
          email: String(recipient.email || '').trim().toLowerCase(),
          name: String(recipient.name || '').trim(),
        }))
        .filter((recipient) => recipient.email)
    : [];

  if (!cleanSubject || !cleanBody || cleanRecipients.length === 0) {
    return res.status(400).json({ error: 'Subject, body, and at least one recipient are required' });
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#0f172a">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;padding:28px 16px">
    <tr><td align="center">
      <table width="620" cellpadding="0" cellspacing="0" style="max-width:620px;width:100%;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden">
        <tr><td style="background:#0f172a;padding:24px 32px;color:#ffffff;font-size:20px;font-weight:800">Hinrichs Specialty Services</td></tr>
        <tr><td style="padding:28px 32px;font-size:15px;color:#334155">${textToHtml(cleanBody)}</td></tr>
        <tr><td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 32px;color:#64748b;font-size:12px">Questions? Reply to this email or call (402) 759-2210.</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const sgRes = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      personalizations: cleanRecipients.map((recipient) => ({
        to: [{ email: recipient.email, name: recipient.name || recipient.email }],
      })),
      from: {
        email: process.env.SENDGRID_FROM_EMAIL || 'billing@hinrichsspecialtyservices.com',
        name: process.env.SENDGRID_FROM_NAME || 'Hinrichs Specialty Services',
      },
      subject: cleanSubject,
      content: [{ type: 'text/html', value: html }],
    }),
  });

  if (!sgRes.ok) {
    const err = await sgRes.json().catch(() => ({}));
    console.error('[send-campaign] SendGrid error:', err);
    return res.status(502).json({ error: 'Email delivery failed' });
  }

  return res.json({ success: true, delivered: cleanRecipients.length });
};
