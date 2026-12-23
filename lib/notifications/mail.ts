import { emailSender } from './channels';

/** Sends one plain-text email through Brevo. */
export async function sendMail(mail: {
  to: string;
  subject: string;
  text: string;
  headers?: Record<string, string>;
}) {
  const sender = emailSender();
  if (!sender) throw new Error('EMAIL_NOT_CONFIGURED');
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': sender.apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sender: { name: 'DPM FIPP UNIMA', email: sender.from },
      to: [{ email: mail.to }],
      subject: mail.subject,
      textContent: mail.text,
      headers: mail.headers,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`EMAIL_${response.status}`);
}
