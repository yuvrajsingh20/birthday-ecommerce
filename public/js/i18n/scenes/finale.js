/**
 * Strings for the "finale" scene (the last screen of the film). Registered by
 * js/film/scenes/finale.js at module load.
 *
 * Placeholders: {name} recipient first name, {from} sender first name.
 * Key names avoid finale.send / finale.sendAnon / finale.sendHint / finale.open, which the
 * builder bundle already uses for the label it passes in ctx.finaleCta.
 *
 * No-break spaces ( ) keep an emoji on the line of the word before it, and keep short
 * phrases together ("just for you", "आपके लिए", "Send it to") so lines never break inside them.
 *
 * Hindi stays gender-neutral: the recipient is आप, actions are imperatives with आप
 * (देखें / बनाइए / भेजें), and the by-line and the hint have no verb that could agree with a
 * person (no भेजेंगे / भेजेंगी, no बनाया / बनाई).
 *
 * Accessible names start with the visible label, so voice control ("click Watch again") works.
 */
export default {
  en: {
    'finale.happy': 'Happy',
    'finale.birthday': 'Birthday',
    'finale.name': '{name}!',
    'finale.nameAnon': 'to you! 🎉',
    'finale.by': 'Made with love, just for you — {from} 💛',
    'finale.byAnon': 'Made with love, just for you 💛',
    'finale.cta': 'Send it to {name} 🎁',
    'finale.ctaAnon': 'Send the surprise 🎁',
    'finale.ctaHint': '🔗 This creates the private link you’ll send them',
    'finale.replay': 'Watch again',
    'finale.replayAria': 'Watch again, from the very start',
    'finale.makeOwn': 'Make one for someone 🎂',
    'finale.makeOwnAria': 'Make one for someone (opens in a new tab)',
    'finale.mascot': 'Birthday cake buddy. Tap to make it dance',
  },
  hi: {
    'finale.happy': 'जन्मदिन',
    'finale.birthday': 'मुबारक हो',
    'finale.name': '{name}!',
    'finale.nameAnon': 'आपको! 🎉',
    'finale.by': 'ढेर सारे प्यार से, सिर्फ़ आपके लिए — {from} 💛',
    'finale.byAnon': 'ढेर सारे प्यार से, सिर्फ़ आपके लिए 💛',
    'finale.cta': '{name} को भेजें 🎁',
    'finale.ctaAnon': 'सरप्राइज़ भेजें 🎁',
    'finale.ctaHint': '🔗 इससे उन्हें भेजने के लिए आपका निजी लिंक बनेगा',
    'finale.replay': 'फिर से देखें',
    'finale.replayAria': 'फिर से देखें, बिल्कुल शुरू से',
    'finale.makeOwn': 'किसी अपने के लिए आप भी बनाइए 🎂',
    'finale.makeOwnAria': 'किसी अपने के लिए आप भी बनाइए (नए टैब में खुलेगा)',
    'finale.mascot': 'जन्मदिन का नन्हा केक दोस्त। टैप करके इसे नचाइए',
  },
};
