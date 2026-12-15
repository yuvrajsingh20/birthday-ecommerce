/**
 * Transactional email (Gmail SMTP via app password).
 * Sends a purchase confirmation with the gift link when the buyer left an email.
 * Never includes the PIN. Failures are logged and never block activation.
 */
import nodemailer from 'nodemailer';
import { config } from './config.js';
import { esc } from './site/html.js';
import * as ledger from './ledger.js';
import { detailsFor, shortName } from './occasion.js';

function mailConfigured() {
  return Boolean(config.mail.host && config.mail.user && config.mail.pass);
}

function giftLink(gift) {
  const origin = (config.baseUrl || config.siteUrl || '').replace(/\/+$/, '');
  return origin ? `${origin}/g/${gift.id}` : `/g/${gift.id}`;
}

function formatWhen(ms) {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return '';
  }
}

function buildPurchaseEmail(gift) {
  const brand = config.brandName || 'Wishora';
  const first = shortName(gift);
  const { emoji } = detailsFor(gift);
  const url = giftLink(gift);
  const invoice = gift.invoiceNo || '';
  const until = formatWhen(gift.expiresAt);
  const support = config.mail.fromEmail || config.supportEmail || config.mail.user;
  const hi = gift.lang === 'hi';

  const subject = hi
    ? (first ? `${brand}: ${first} के लिए सरप्राइज़ लिंक तैयार है ${emoji}` : `${brand}: आपका सरप्राइज़ लिंक तैयार है ${emoji}`)
    : (first ? `${brand}: your surprise for ${first} is ready ${emoji}` : `${brand}: your surprise link is ready ${emoji}`);

  const heading = hi
    ? (first ? `${first} के लिए सरप्राइज़ तैयार है` : 'आपका सरप्राइज़ तैयार है')
    : (first ? `Your surprise for ${first} is ready` : 'Your surprise is ready');

  // A free coupon order had no payment, so it doesn't say "payment received".
  const free = gift.payment && gift.payment.provider === 'free';
  const lead = hi
    ? `${free ? '' : 'भुगतान मिल गया। '}नीचे आपके गिफ्ट का निजी लिंक है — इसे और PIN अलग से शेयर करें।`
    : `${free ? '' : 'Payment received. '}Here is your private gift link — share it when you are ready, and tell them the PIN yourself.`;

  const cta = hi ? 'गिफ्ट लिंक खोलें' : 'Open gift link';
  const pinNote = hi
    ? 'सुरक्षा के लिए PIN इस ईमेल में नहीं है। जो PIN आपने चुना था, वही उन्हें बताएँ।'
    : 'For safety, the PIN is not in this email. Tell them the PIN you chose when you made the gift.';
  const validLine = until
    ? (hi ? `लिंक ${until} तक खुला रहता है।` : `This link stays open until ${until}.`)
    : (hi ? `लिंक लगभग ${config.linkExpiryDays} दिनों तक खुला रहता है।` : `This link stays open for about ${config.linkExpiryDays} days.`);
  const invLine = invoice ? (hi ? `इनवॉइस: ${invoice}` : `Invoice: ${invoice}`) : '';
  const help = hi
    ? `मदद चाहिए? ${support} पर लिखें।`
    : `Need help? Reply to this email or write to ${support}.`;

  const text = [
    heading,
    '',
    lead,
    '',
    url,
    '',
    pinNote,
    validLine,
    invLine,
    '',
    help,
    '',
    `— ${brand}`,
  ].filter(Boolean).join('\n');

  const html = `<!DOCTYPE html>
<html lang="${hi ? 'hi' : 'en'}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#fff8f3;font-family:'Nunito',Segoe UI,Helvetica,Arial,sans-serif;color:#4e3a35;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fff8f3;padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #f1dccf;box-shadow:0 10px 30px rgba(74,38,26,0.08);">
          <tr>
            <td style="padding:28px 28px 8px;background:linear-gradient(160deg,#d9552a 0%,#c2401c 55%,#b0361a 100%);color:#fff;">
              <p style="margin:0 0 6px;font-size:13px;letter-spacing:0.08em;text-transform:uppercase;font-weight:800;opacity:0.9;">${esc(brand)}</p>
              <h1 style="margin:0;font-size:26px;line-height:1.25;font-weight:800;">${esc(heading)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px 8px;font-size:16px;line-height:1.6;">
              <p style="margin:0 0 18px;">${esc(lead)}</p>
              <p style="margin:0 0 22px;text-align:center;">
                <a href="${esc(url)}" style="display:inline-block;padding:14px 26px;border-radius:999px;background:linear-gradient(160deg,#d9552a 0%,#c2401c 100%);color:#ffffff;text-decoration:none;font-weight:800;font-size:16px;">${esc(cta)}</a>
              </p>
              <p style="margin:0 0 14px;padding:14px 16px;border-radius:14px;background:#fff8f3;border:1px solid #f1dccf;word-break:break-all;font-size:14px;">
                <a href="${esc(url)}" style="color:#c2401c;font-weight:700;text-decoration:none;">${esc(url)}</a>
              </p>
              <p style="margin:0 0 10px;font-size:14px;color:#7e6862;">${esc(pinNote)}</p>
              <p style="margin:0 0 6px;font-size:14px;color:#7e6862;">${esc(validLine)}</p>
              ${invLine ? `<p style="margin:0 0 6px;font-size:14px;color:#7e6862;">${esc(invLine)}</p>` : ''}
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 28px;font-size:13px;line-height:1.55;color:#a08c86;">
              <p style="margin:0 0 8px;">${esc(help)}</p>
              <p style="margin:0;">— ${esc(brand)}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html, url };
}

let transporter;
function getTransporter() {
  if (!mailConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.mail.host,
      port: config.mail.port,
      secure: config.mail.secure,
      auth: { user: config.mail.user, pass: config.mail.pass },
    });
  }
  return transporter;
}

/**
 * Email the buyer their gift link once, after a successful activation.
 * @returns {Promise<boolean>}
 */
export async function sendPurchaseEmail(gift, save) {
  try {
    if (!mailConfigured() || !gift) return false;
    const to = gift.contact && gift.contact.email;
    if (!to) return false;
    if (gift.mail && gift.mail.purchaseSentAt) return false;

    const payload = buildPurchaseEmail(gift);
    const transport = getTransporter();
    if (!transport) return false;

    await transport.sendMail({
      from: `"${config.brandName}" <${config.mail.fromEmail}>`,
      to,
      replyTo: config.mail.fromEmail,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });

    gift.mail = { ...(gift.mail || {}), purchaseSentAt: Date.now(), to };
    if (save) await save(gift);
    await ledger.record('purchase_email_sent', { giftId: gift.id, to }).catch(() => {});
    return true;
  } catch (err) {
    console.warn('[mail] purchase email failed:', err.message || err);
    await ledger.record('purchase_email_failed', { giftId: gift && gift.id, note: String(err.message || err).slice(0, 200) }).catch(() => {});
    return false;
  }
}

export const _test = { buildPurchaseEmail, mailConfigured, giftLink };
