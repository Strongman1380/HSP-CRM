module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { surveyTitle, surveyId, submittedAt, response } = req.body || {};

  // Log to console regardless (visible in Firebase function logs)
  console.log(`[Survey Notification] New response for "${surveyTitle}" (${surveyId}) at ${submittedAt}`);

  const apiKey = process.env.RESEND_API_KEY;
  const notifyEmail = process.env.NOTIFY_EMAIL;

  if (!apiKey || !notifyEmail) {
    // Gracefully skip email if env vars not configured
    return res.json({ success: true, method: 'log-only' });
  }

  // Build a readable summary of the response
  const rows = Object.entries(response || {})
    .map(([key, val]) => {
      const value = Array.isArray(val) ? val.join(', ') : val;
      return `<tr><td style="padding:6px 12px;font-weight:600;color:#374151;white-space:nowrap">${key}</td><td style="padding:6px 12px;color:#6b7280">${value || '—'}</td></tr>`;
    })
    .join('');

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:640px;margin:0 auto">
      <div style="background:#2563eb;padding:24px 32px;border-radius:12px 12px 0 0">
        <h1 style="color:#fff;margin:0;font-size:20px">New Survey Response</h1>
      </div>
      <div style="background:#ffffff;border:1px solid #e5e7eb;border-top:none;padding:24px 32px;border-radius:0 0 12px 12px">
        <p style="color:#374151;margin:0 0 8px"><strong>Survey:</strong> ${surveyTitle}</p>
        <p style="color:#6b7280;font-size:14px;margin:0 0 24px">Submitted: ${new Date(submittedAt).toLocaleString()}</p>
        <table style="width:100%;border-collapse:collapse;background:#f9fafb;border-radius:8px;overflow:hidden">
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;

  try {
    const emailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Survey Platform <onboarding@resend.dev>',
        to: notifyEmail,
        subject: `New Response: ${surveyTitle}`,
        html,
      }),
    });

    if (!emailRes.ok) {
      const err = await emailRes.text();
      console.error('Resend error:', err);
      return res.json({ success: false, error: 'Email failed' });
    }

    return res.json({ success: true, method: 'email' });
  } catch (err) {
    console.error('Notify error:', err);
    return res.json({ success: false, error: err.message });
  }
};
