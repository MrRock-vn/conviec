const env = require('../config/env');

/**
 * Send transactional OTP email via Brevo HTTP API (HTTPS port 443, Render Free safe).
 * Falls back cleanly to demo mode when BREVO_API_KEY is not configured.
 */
async function sendOtpEmail({ toEmail, toName, subject, otp, purpose = 'Xác thực 2FA' }) {
  if (!env.brevoApiKey) {
    console.log(`[Mailer Demo] (${purpose}) OTP for ${toEmail}: ${otp}`);
    return { sent: false, demoMode: true, provider: 'demo' };
  }

  const htmlContent = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
      <h2 style="color:#1d4ed8;margin-top:0;">SecureCloud Drive — ${purpose}</h2>
      <p>Xin chào <strong>${toName || toEmail}</strong>,</p>
      <p>Mã OTP bảo mật 6 chữ số của bạn là:</p>
      <div style="font-size:32px;font-weight:700;letter-spacing:8px;color:#0f172a;background:#f1f5f9;padding:16px;text-align:center;border-radius:8px;">
        ${otp}
      </div>
      <p style="font-size:13px;color:#64748b;margin-top:16px;">
        Mã có hiệu lực trong 5–10 phút, tối đa 5 lần nhập sai và chỉ dùng 1 lần. Nếu bạn không yêu cầu, hãy bỏ qua email này.
      </p>
    </div>
  `;

  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.brevoApiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: env.brevoSenderName, email: env.brevoSenderEmail },
        to: [{ email: toEmail, name: toName || toEmail }],
        subject,
        htmlContent,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error(`[Mailer Brevo Error] HTTP ${res.status}: ${errText}`);
      return { sent: false, demoMode: true, provider: 'brevo-fallback', error: `HTTP ${res.status}` };
    }

    return { sent: true, demoMode: false, provider: 'brevo' };
  } catch (err) {
    console.error('[Mailer Brevo Network Error]', err.message);
    return { sent: false, demoMode: true, provider: 'brevo-fallback', error: err.message };
  }
}

module.exports = { sendOtpEmail };
