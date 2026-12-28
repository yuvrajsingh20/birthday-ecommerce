/** Step 4: who guests answer, and the message that is ready for them when they do. */
import { h, cleanName } from '../../../core/dom.js';
import { CARD_LIMITS, whatsappNumber, phoneText } from '../../../core/cards.js';
import { textField } from '../../kit/fields.js';
import { LACK, clean } from '../copy.js';
import { toGift } from '../film/gift.js';
import { remark, put } from './fields.js';

const MAX = CARD_LIMITS.wedding.contact;
const BAD = 'That doesn\'t look like a WhatsApp number. Ten digits are enough, or start with + for another country.';

/** '9876543210' as '+91 98765 43210'. What isn't a number yet stays as it was typed. */
const asWritten = (text) => phoneText(whatsappNumber(text) || '') || text;

/** What a guest's phone will have typed already (film/gift.js writes it into the link). */
function messageFor(draft) {
  const { reply } = toGift({ ...draft, ...clean(draft), photos: [] });
  return reply && reply.link ? new URL(reply.link).searchParams.get('text').trim() : '';
}

export function replyStep({ store, changed }) {
  const { card } = store.get();
  const about = remark();
  const message = h('p', { class: 'wm-slip__words' });
  const slip = h('div', { class: 'wm-slip' }, h('p', { class: 'wm-slip__head', text: 'The message your guests start from' }), message);

  function show() {
    const now = store.get().card;
    const bad = whatsappNumber(now.rsvpPhone) === null;
    about.say(bad ? BAD : '');
    phone.input.setAttribute('aria-invalid', String(bad));
    const words = messageFor(store.get());
    slip.hidden = !words;
    message.textContent = words;
  }
  const write = (key) => (text) => { put(store, { [key]: text }); show(); changed(); };

  const name = textField({
    label: 'Name', optional: true, hint: 'A cousin, a friend, or you', value: card.rsvpName, max: MAX, attrs: { autocapitalize: 'words', spellcheck: 'false' },
    onText: write('rsvpName'),
  });
  const phone = textField({
    label: 'WhatsApp number', optional: true, hint: '98765 43210', value: asWritten(card.rsvpPhone), max: MAX, last: true, attrs: { inputmode: 'tel' },
    onText: write('rsvpPhone'),
  });
  const tidy = () => { if (asWritten(phone.input.value) !== phone.input.value) phone.set(asWritten(phone.input.value)); };
  phone.input.addEventListener('change', tidy);
  show();

  return {
    title: 'Who takes the replies?',
    sub: 'Guests tap a button, and their answer goes to this person on WhatsApp.',
    body: h('div', { class: 'wm-step' }, name.el, h('div', { class: 'wm-group' }, phone.el, about.el), slip,
      h('p', { class: 'wm-plain', text: 'Everyone who has the link can see this name and this number.' })),
    lack: () => LACK.reply(store.get()),
    skip: () => { const now = store.get().card; return now.rsvpName.trim() || now.rsvpPhone.trim() ? '' : 'Leave this out for now'; },
    stale: (() => {
      const key = () => { const { sender, recipient, card: now } = store.get(); return [sender, recipient, now.date].join('|'); };
      const built = key();
      return () => key() !== built;
    })(),
    leave() { tidy(); name.set(cleanName(name.input.value)); },
  };
}
