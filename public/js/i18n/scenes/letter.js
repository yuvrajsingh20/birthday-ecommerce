/**
 * Strings for the "letter" scene (the envelope, then the sender's letter). Registered by
 * js/film/scenes/letter.js at module load.
 *
 * Placeholders: {name} recipient first name, {from} sender first name.
 * The *Anon variants are used when a name is missing.
 *
 * Hindi notes: the recipient is addressed as आप and nothing inflects for anyone's gender:
 * "{from} ने … चिट्ठी लिखी है" agrees with चिट्ठी, the rest are imperatives with आप or noun
 * phrases, and the fallback letter's verbs agree with nouns (दिन, साल).
 */
export default {
  en: {
    'letter.title': 'One last thing, {name}',
    'letter.titleAnon': 'One last thing…',
    'letter.sub': '{from} wrote you a letter.',
    'letter.subAnon': 'Someone special wrote you a letter.',
    'letter.hint': 'Tap to open',
    'letter.openAria': 'Open the letter',

    'letter.aria': 'A letter from {from}',
    'letter.ariaAnon': 'A letter for you',
    'letter.greeting': 'Dear {name},',
    'letter.greetingAnon': 'Dear you,',
    'letter.signoff': 'With all my love,',
    'letter.signature': '— {from}',
    'letter.signatureAnon': '— someone special',

    // Only shown if the letter somehow arrives empty.
    'letter.fallback': 'Happy birthday, {name}! I hope today is as lovely as your smile. May this year bring you slow mornings, big laughs and lots of sweet surprises. Sending you so much love 💛',
    'letter.fallbackAnon': 'Happy birthday! I hope today is as lovely as your smile. May this year bring you slow mornings, big laughs and lots of sweet surprises. Sending you so much love 💛',
  },
  hi: {
    'letter.title': 'बस एक आख़िरी बात, {name}',
    'letter.titleAnon': 'बस एक आख़िरी बात…',
    'letter.sub': '{from} ने आपके लिए एक चिट्ठी लिखी है।',
    'letter.subAnon': 'किसी ख़ास ने आपके लिए एक चिट्ठी लिखी है।',
    'letter.hint': 'खोलने के लिए टैप करें',
    'letter.openAria': 'चिट्ठी खोलें',

    'letter.aria': '{from} की चिट्ठी',
    'letter.ariaAnon': 'आपके लिए एक चिट्ठी',
    'letter.greeting': 'प्रिय {name},',
    'letter.greetingAnon': 'प्रिय दोस्त,',
    'letter.signoff': 'ढेर सारे प्यार के साथ,',
    'letter.signature': '— {from}',
    'letter.signatureAnon': '— कोई ख़ास',

    'letter.fallback': 'जन्मदिन मुबारक हो, {name}! दुआ है कि आज का दिन आपकी मुस्कान जितना ही प्यारा हो। यह साल आपके लिए सुकून भरी सुबहें, खुलकर हँसी और ढेर सारे मीठे सरप्राइज़ लेकर आए। आपको बहुत सारा प्यार 💛',
    'letter.fallbackAnon': 'जन्मदिन मुबारक हो! दुआ है कि आज का दिन आपकी मुस्कान जितना ही प्यारा हो। यह साल आपके लिए सुकून भरी सुबहें, खुलकर हँसी और ढेर सारे मीठे सरप्राइज़ लेकर आए। आपको बहुत सारा प्यार 💛',
  },
};
