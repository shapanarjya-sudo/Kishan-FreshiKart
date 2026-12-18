import nodemailer, { type Transporter } from 'nodemailer';

const BRAND = '#0F6A3C';
const ACCENT = '#FF8A00';

let cachedTransporter: Transporter | null = null;
let cachedKey = '';

export function isOtpMailerConfigured(): boolean {
  return Boolean(process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim());
}

function getTransporter(): Transporter {
  const user = (process.env.GMAIL_USER ?? '').trim();
  const pass = (process.env.GMAIL_APP_PASSWORD ?? '').replace(/\s+/g, '');
  if (!user || !pass) {
    throw new Error('GMAIL_USER and GMAIL_APP_PASSWORD are not configured.');
  }
  const key = `${user}:${pass.length}`;
  if (!cachedTransporter || cachedKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user, pass },
    });
    cachedKey = key;
  }
  return cachedTransporter;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export async function sendLoginOtpEmail(to: string, otp: string): Promise<void> {
  const fromUser = (process.env.GMAIL_USER ?? '').trim();
  const transporter = getTransporter();
  const safeOtp = escapeHtml(otp);

  const text = `Your Freshikart login code is ${otp}. This code expires in 10 minutes. If you did not request this, you can safely ignore this email.`;
  const html = `<!doctype html>
<html>
  <body style="margin:0;background:#f7faf8;font-family:Arial,Helvetica,sans-serif;padding:24px;">
    <div style="max-width:460px;margin:0 auto;background:#ffffff;border-radius:18px;border:2px solid #e3eee7;padding:28px;">
      <div style="font-size:22px;font-weight:800;color:${BRAND};">Freshikart</div>
      <div style="height:3px;background:${BRAND};margin:12px 0 22px;border-radius:2px;"></div>
      <h2 style="margin:0 0 10px;color:${BRAND};font-size:19px;">Your login code</h2>
      <p style="margin:0 0 18px;color:#1f2933;font-size:15px;line-height:1.5;">
        Use the 6-digit code below to sign in to your Freshikart account. It expires in <strong>10 minutes</strong>.
      </p>
      <div style="text-align:center;background:#f3f9f5;border:2px dashed ${BRAND};border-radius:14px;padding:18px 12px;margin:0 0 18px;">
        <span style="font-size:32px;font-weight:800;letter-spacing:8px;color:${BRAND};">${safeOtp}</span>
      </div>
      <p style="margin:0 0 8px;color:#4a5a50;font-size:13px;line-height:1.5;">
        Never share this code with anyone. If you did not request this login, you can safely ignore this email.
      </p>
      <div style="margin-top:20px;padding-top:14px;border-top:1px solid #e8f0eb;font-size:12px;color:${BRAND};">
        Fresh vegetables from Pokaran, Rajasthan · <span style="color:${ACCENT};font-weight:700;">Freshikart</span>
      </div>
    </div>
  </body>
</html>`;

  await transporter.sendMail({
    from: `"Freshikart" <${fromUser}>`,
    to,
    subject: `${otp} is your Freshikart login code`,
    text,
    html,
  });
}
