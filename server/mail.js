/**
 * Transactional email (Gmail SMTP via app password).
 * Sends a purchase confirmation with the gift link when the buyer left an email.
 * Never includes the PIN. Failures are logged and never block activation.
 */
import nodemailer from 'nodemailer';
import { config } from './config.js';
import { esc } from './site/html.js';
import * as ledger from './ledger.js';
import { detailsFor, isMixtape, isRecap, shortName } from './occasion.js';
import { cardOf, isOpen } from './cards.js';
import { linkLife } from './link-life.js';

function mailConfigured() {
  return Boolean(config.mail.host && config.mail.user && config.mail.pass);
}

const siteLink = (path) => `${(config.baseUrl || config.siteUrl || '').replace(/\/+$/, '')}${path}`;
const giftLink = (gift) => siteLink(`/g/${gift.id}`);

/** The date in India, like the share screen shows it: the server's own clock may run in UTC. */
function formatWhen(ms, hi) {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
  } catch {
    return '';
  }
}

function buildPurchaseEmail(gift) {
  const brand = config.brandName || 'Wishora';
  const first = shortName(gift);
  const { emoji, builderPath } = detailsFor(gift);
  const url = giftLink(gift);
  const invoice = gift.invoiceNo || '';
  const support = config.mail.fromEmail || config.supportEmail || config.mail.user;
  const hi = gift.lang === 'hi';
  const until = formatWhen(gift.expiresAt, hi);
  // A card says what it is: "your apology card for Riya is ready".
  const card = cardOf(gift);
  const ready = card ? card.mail(first)[hi ? 'hi' : 'en'] : '';

  const subject = ready ? `${brand}: ${ready} ${emoji}` : hi
    ? (first ? `${brand}: ${first} के लिए सरप्राइज़ लिंक तैयार है ${emoji}` : `${brand}: आपका सरप्राइज़ लिंक तैयार है ${emoji}`)
    : (first ? `${brand}: your surprise for ${first} is ready ${emoji}` : `${brand}: your surprise link is ready ${emoji}`);

  const heading = ready ? ready[0].toUpperCase() + ready.slice(1) : hi
    ? (first ? `${first} के लिए सरप्राइज़ तैयार है` : 'आपका सरप्राइज़ तैयार है')
    : (first ? `Your surprise for ${first} is ready` : 'Your surprise is ready');

  // A free coupon order had no payment, so it doesn't say "payment received".
  const free = gift.payment && gift.payment.provider === 'free';
  let lead = hi
    ? `${free ? '' : 'भुगतान मिल गया। '}नीचे आपके गिफ्ट का निजी लिंक है — इसे और PIN अलग से शेयर करें।`
    : `${free ? '' : 'Payment received. '}Here is your private gift link — share it when you are ready, and tell them the PIN yourself.`;

  const cta = isOpen(gift) ? (hi ? 'न्योता खोलें' : 'Open the invitation') : hi ? 'गिफ्ट लिंक खोलें' : 'Open gift link';
  let pinNote = hi
    ? 'सुरक्षा के लिए PIN इस ईमेल में नहीं है। जो PIN आपने चुना था, वही उन्हें बताएँ।'
    : 'For safety, the PIN is not in this email. Tell them the PIN you chose when you made the gift.';
  if (isRecap(gift)) {
    // A recap's PIN is made for the buyer. The browser they paid from shows it, and changes what can still change.
    const maker = siteLink(builderPath);
    const [what, whatHi] = isMixtape(gift) ? ['the photos and the captions', 'तस्वीरें व कैप्शन'] : ['the photos and the song', 'तस्वीरें व गाना'];
    pinNote = hi
      ? `सुरक्षा के लिए PIN इस ईमेल में नहीं है। जिस ब्राउज़र से भुगतान किया था, उसमें ${maker} खोलें: वहाँ PIN दिखेगा, और ${whatHi} भी वहीं बदल सकते हैं।`
      : `For safety, the PIN is not in this email. Open ${maker} in the browser you paid from: it shows the PIN, and you can still change ${what} there.`;
  }
  if (card) {
    // Its PIN is made for the buyer too. An invitation has none: it goes to every guest.
    const maker = siteLink(builderPath);
    if (isOpen(gift)) {
      lead = hi
        ? `${free ? '' : 'भुगतान मिल गया। '}नीचे आपके न्योते का लिंक है। जिसके पास यह लिंक होगा वह इसे खोल सकता है, इसलिए इसे अपने मेहमानों को भेजिए।`
        : `${free ? '' : 'Payment received. '}Here is the link to your invitation. Anyone who has it can open it, so send it to your guests.`;
      pinNote = hi
        ? `मेहमानों को PIN नहीं चाहिए। तारीख़, जगह या डिज़ाइन बदलना हो या पोस्टर और वीडियो चाहिए, तो जिस ब्राउज़र से भुगतान किया था उसमें ${maker} खोलें।`
        : `Guests don't need a PIN. To change the date, the venue or the design, or to save the poster and the video, open ${maker} in the browser you paid from.`;
    } else {
      pinNote = hi
        ? `सुरक्षा के लिए PIN इस ईमेल में नहीं है। जिस ब्राउज़र से भुगतान किया था, उसमें ${maker} खोलें: वहाँ PIN दिखेगा, और तस्वीरें भी वहीं बदल सकते हैं।`
        : `For safety, the PIN is not in this email. Open ${maker} in the browser you paid from: it shows the PIN, and you can still change the photos there.`;
    }
  }
  const validLine = until
    ? (hi ? `लिंक ${until} तक खुला रहेगा। फिर यह बंद हो जाएगा, और तस्वीरें व संदेश डिलीट हो जाएँगे।` : `This link stays open until ${until}. Then it closes, and the photos and messages are deleted.`)
    : (hi ? `लिंक ${linkLife(config.linkExpiryDays, 'hi')} तक खुला रहता है। फिर यह बंद हो जाता है, और तस्वीरें व संदेश डिलीट हो जाते हैं।` : `This link stays open for ${linkLife(config.linkExpiryDays)}. Then it closes, and the photos and messages are deleted.`);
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
