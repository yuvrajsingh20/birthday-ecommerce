/**
 * Strings for the "finale" scene (the last screen of the film). Registered by
 * js/film/scenes/finale.js at module load.
 *
 * Placeholders: {name} recipient first name, {from} sender first name.
 * Key names avoid finale.send / finale.sendAnon / finale.sendHint / finale.open, which the
 * builder bundle already uses for the label it passes in ctx.finaleCta.
 *
 * Emoji are joined to the word before them with a no-break space (\u00a0) so they never wrap
 * onto a line of their own.
 *
 * Hindi stays gender-neutral: the recipient is आप, actions are imperatives with आप
 * (देखें / बनाइए / भेजें), and the by-line is a noun phrase (बनाया agrees with the gift,
 * never with a person).
 */
export default {
  en: {
    'finale.happy': 'Happy',
    'finale.birthday': 'Birthday',
    'finale.name': '{name}!',
    'finale.nameAnon': 'to you!\u00a0🎉',
    'finale.by': 'Made with love, just for you —\u00a0{from}\u00a0💛',
    'finale.byAnon': 'Made with love, just for you\u00a0💛',
    'finale.cta': 'Send it to {name}\u00a0🎁',
    'finale.ctaAnon': 'Send the surprise\u00a0🎁',
    'finale.ctaHint': '🔗\u00a0This creates the private link you’ll send them',
    'finale.replay': 'Watch again',
    'finale.replayAria': 'Watch the whole surprise again from the start',
    'finale.makeOwn': 'Make one for someone\u00a0🎂',
    'finale.makeOwnAria': 'Make a birthday surprise for someone (opens in a new tab)',
    'finale.mascot': 'Birthday cake buddy. Tap to make it dance',
  },
  hi: {
    'finale.happy': 'जन्मदिन',
    'finale.birthday': 'मुबारक हो',
    'finale.name': '{name}!',
    'finale.nameAnon': 'आपको!\u00a0🎉',
    'finale.by': 'प्यार से बनाया, सिर्फ़ आपके लिए —\u00a0{from}\u00a0💛',
    'finale.byAnon': 'प्यार से बनाया, सिर्फ़ आपके लिए\u00a0💛',
    'finale.cta': '{name} को भेजें\u00a0🎁',
    'finale.ctaAnon': 'सरप्राइज़ भेजें\u00a0🎁',
    'finale.ctaHint': '🔗\u00a0इससे वो निजी लिंक बनेगा, जो आप उन्हें भेजेंगे',
    'finale.replay': 'फिर से देखें',
    'finale.replayAria': 'पूरा सरप्राइज़ शुरू से फिर देखें',
    'finale.makeOwn': 'किसी अपने के लिए आप भी बनाइए\u00a0🎂',
    'finale.makeOwnAria': 'किसी अपने के लिए जन्मदिन का सरप्राइज़ बनाइए (नए टैब में खुलेगा)',
    'finale.mascot': 'जन्मदिन वाला केक दोस्त। टैप करके इसे नचाइए',
  },
};
