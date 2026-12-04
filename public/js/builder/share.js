/**
 * Share sheet shown after payment: the gift link ticket, the PIN, WhatsApp / copy buttons.
 * openShare({ order, config, onAnother }) -> Promise (resolves when closed)
 */
import { h, copyText, vibrate } from '../core/dom.js';
import { t, tIn } from '../core/i18n.js';
import * as audio from '../core/audio.js';
import { icon, toast, openModal } from '../core/ui.js';
import { setOrder, getOrder } from '../core/store.js';
import { firstName } from './steps.js';

let notSentShown = false;

export function openShare({ order, config, onAnother }) {
  return new Promise((resolve) => {
    const name = firstName(order.recipient);
    const days = (config && config.linkExpiryDays) || 90;
    const url = order.url;
    const pretty = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
    let shared = !!order.shared;
    let pinCopied = false;

    const markShared = () => {
      if (shared) return;
      shared = true;
      setOrder({ ...(getOrder() || order), shared: true });
      copyPill.classList.remove('share-pulse');
      if (pinBtn && !pinCopied) pinBtn.classList.add('share-pulse');
    };

    const copyPillLabel = h('span', { text: t('share.tapCopy') });
    const copyPill = h('span', { class: ['share-pill', !shared && 'share-pulse'] }, icon('copy'), copyPillLabel);
    const ticket = h('button', { class: 'share-ticket', type: 'button', attrs: { 'aria-label': t('share.copyLink') } },
      h('span', { class: 'share-label', text: name ? t('share.linkFor', { name }) : t('share.linkFor', { name: '' }) }),
      h('span', { class: 'share-url', text: pretty }),
      copyPill,
      h('span', { class: 'share-stub' },
        h('span', {}, icon('clock'), t('share.validFor', { days })),
        h('span', {}, icon('heart'), t('share.unlimited'))));

    let pinBtn = null;
    let pinBlock = null;
    if (order.pin) {
      pinBtn = h('button', { class: 'btn btn-secondary', type: 'button', text: t('share.copyPin') });
      pinBlock = h('div', {},
        h('div', { class: 'share-pin' },
          h('div', {}, h('span', { class: 'share-label', text: name ? t('share.pinFor', { name }) : t('share.pinFor', { name: '' }) }), h('span', { class: 'share-pin-value', text: order.pin })),
          pinBtn),
        h('p', { class: 'share-note', text: t('share.pinNote', { name: name || '' }) }));
      pinBtn.addEventListener('click', async () => {
        const ok = await copyText(order.pin);
        pinCopied = true;
        pinBtn.classList.remove('share-pulse');
        pinBtn.textContent = ok ? t('share.pinCopied') : order.pin;
        audio.sfx('tap');
        setTimeout(() => { pinBtn.textContent = t('share.copyPin'); }, 2200);
      });
    } else {
      pinBlock = h('p', { class: 'share-note', text: t('share.pinUnknown') });
    }

    const wa = h('a', {
      class: 'btn btn-wa btn-block',
      attrs: { href: waLink(order, url), target: '_blank', rel: 'noopener' },
    }, icon('whatsapp'), h('span', { text: t('share.whatsapp') }));
    const copyBtn = h('button', { class: 'btn btn-outline btn-block', type: 'button' }, icon('link', 'btn-icon'), h('span', { text: t('share.copyLink') }));
    const watch = h('a', { class: 'btn btn-ghost btn-block', attrs: { href: url, target: '_blank', rel: 'noopener' } }, icon('eye', 'btn-icon'), h('span', { text: t('share.watch') }));
    const another = h('button', { class: 'btn btn-link share-another', type: 'button' }, t('share.another'));

    const content = h('div', {},
      h('h2', { class: 'share-h', text: name ? t('share.heading', { name }) : t('share.headingAnon') }),
      ticket,
      pinBlock,
      h('div', { class: 'share-actions' }, wa, copyBtn, watch),
      h('p', { class: 'share-sealed', text: t('share.sealed') }),
      h('div', { style: { textAlign: 'center' } }, another));

    async function copyLink(btnLabel) {
      const ok = await copyText(url);
      audio.sfx('tap');
      vibrate(10);
      if (ok) {
        toast(t('share.toastCopied'));
        if (btnLabel) {
          btnLabel.textContent = t('share.linkCopied');
          setTimeout(() => { btnLabel.textContent = t('share.copyLink'); }, 2200);
        }
        copyPillLabel.textContent = t('share.copied');
        setTimeout(() => { copyPillLabel.textContent = t('share.tapCopy'); }, 2200);
        markShared();
      } else toast(t('share.copyFail'));
    }

    ticket.addEventListener('click', () => {
      const sel = window.getSelection && String(window.getSelection());
      if (sel && sel.length > 3) return;
      copyLink();
    });
    copyBtn.addEventListener('click', () => copyLink(copyBtn.querySelector('span')));
    wa.addEventListener('click', () => { audio.sfx('tap'); markShared(); });
    another.addEventListener('click', () => {
      if (!window.confirm(t('share.anotherConfirm'))) return;
      closing = true;
      modal.close('another');
      if (onAnother) onAnother();
    });

    let closing = false;
    const modal = openModal({
      content,
      className: 'share',
      label: t('share.headingAnon'),
      sheet: true,
      onClose: (reason) => {
        if (reason === 'another') { resolve('another'); return; }
        if (!shared && !notSentShown && !closing) {
          notSentShown = true;
          notSent().then(() => resolve('closed'));
          return;
        }
        resolve('closed');
      },
    });

    function notSent() {
      return new Promise((done) => {
        const wa2 = h('a', { class: 'btn btn-wa btn-block', attrs: { href: waLink(order, url), target: '_blank', rel: 'noopener' } }, icon('whatsapp'), t('share.whatsapp'));
        const copy2 = h('button', { class: 'btn btn-outline btn-block', type: 'button', text: t('share.copyLink') });
        const later = h('button', { class: 'btn btn-ghost btn-block', type: 'button', text: t('share.later') });
        const m = openModal({
          className: 'notsent',
          sheet: true,
          label: t('share.notSentTitleAnon'),
          content: h('div', {},
            h('span', { class: 'notsent-icon' }, icon('link')),
            h('h3', { class: 'notsent-title', text: name ? t('share.notSentTitle', { name }) : t('share.notSentTitleAnon') }),
            h('p', { class: 'notsent-sub', text: t('share.notSentSub') }),
            h('div', { class: 'notsent-actions' }, wa2, copy2, later)),
          onClose: () => done(),
        });
        wa2.addEventListener('click', () => { markShared(); setTimeout(() => m.close(), 300); });
        copy2.addEventListener('click', async () => { await copyLink(); m.close(); });
        later.addEventListener('click', () => m.close());
      });
    }
  });
}

function waLink(order, url) {
  const lang = order.lang === 'hi' ? 'hi' : 'en';
  const name = firstName(order.recipient);
  let msg = tIn(lang, 'share.waMsg', { name, url });
  if (order.pin) msg += tIn(lang, 'share.waPin');
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}
