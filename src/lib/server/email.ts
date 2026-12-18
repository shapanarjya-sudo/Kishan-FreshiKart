import { Resend } from 'resend';
import { statusSentence } from '../format';

const BRAND = '#0F6A3C';

function shell(heading: string, body: string): string {
  return `<!doctype html><html><body style="margin:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:480px;margin:0 auto;padding:24px;">
    <div style="font-size:22px;font-weight:800;color:${BRAND};">Freshikart</div>
    <div style="height:3px;background:${BRAND};margin:12px 0 20px;border-radius:2px;"></div>
    <h2 style="margin:0 0 12px;color:${BRAND};font-size:18px;">${heading}</h2>
    <p style="margin:0 0 16px;color:#111111;font-size:15px;line-height:1.5;">${body}</p>
    <p style="margin:24px 0 0;color:${BRAND};font-size:13px;">Fresh vegetables from Pokaran, Rajasthan.</p>
  </div></body></html>`;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function deliver(to: string, subject: string, html: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error('RESEND_API_KEY is not configured; email skipped.');
    return false;
  }
  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from: process.env.RESEND_FROM ?? 'Freshikart <onboarding@resend.dev>',
      to,
      subject,
      html,
    });
    if (error) {
      console.error('Resend error', error);
      return false;
    }
    return true;
  } catch (error) {
    console.error('Resend failure', error);
    return false;
  }
}

export async function sendStatusEmail(
  to: string,
  itemNames: string[],
  statusLabel: string,
  extra?: string,
): Promise<boolean> {
  const sentence = escapeHtml(statusSentence(itemNames, statusLabel));
  const body = extra ? `${sentence}<br/><br/>${escapeHtml(extra)}` : sentence;
  return deliver(to, `Freshikart: ${statusLabel}`, shell(statusLabel, body));
}

export async function sendEmailAddedEmail(to: string, name: string): Promise<boolean> {
  return deliver(
    to,
    'Freshikart: email added',
    shell('Email added', `Hi ${escapeHtml(name)}, you will now get live order updates from Freshikart on this email.`),
  );
}
