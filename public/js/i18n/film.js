/**
 * Strings shared by the gift film: chrome, lock screen, gate, expired/broken pages.
 * Scene-specific strings live in ./scenes/<id>.js and are registered by each scene.
 *
 * Hindi notes: the recipient's and sender's gender is unknown, so Hindi copy avoids gendered
 * verb endings (uses noun phrases, imperatives with आप, or the honorific plural).
 */
export default {
  en: {
    'common.mute': 'Mute sound',
    'common.unmute': 'Unmute sound',

    'film.region': 'Birthday surprise for {name}',
    'film.back': 'Back',
    'film.backAria': 'Back to editing',
    'film.previewBadge': 'Preview mode',
    'film.tapAnywhere': 'tap anywhere to continue',
    'film.continue': 'Continue',

    'lock.eyebrow': 'A private gift',
    'lock.for': 'For {name}',
    'lock.forYou': 'For you',
    'lock.sub': '{from} locked this gift. Enter the {n}-digit PIN to open it.',
    'lock.subAnon': 'This gift is locked. Enter the {n}-digit PIN to open it.',
    'lock.ask': 'Ask {from} if you do not have it.',
    'lock.askAnon': 'Ask the person who sent it if you do not have it.',
    'lock.hint': 'Hint from {from}:',
    'lock.open': 'Open the gift',
    'lock.backToEdit': 'Back to edit',
    'lock.changePin': 'Change PIN',
    'lock.previewTag': 'Preview',
    'lock.typeAll': 'Type the {n}-digit PIN.',
    'lock.wrong': 'That PIN is not right. Try again.',
    'lock.wrongLeft': (v) => (v.n === 1 ? 'That PIN is not right. 1 try left for now.' : `That PIN is not right. ${v.n} tries left for now.`),
    'lock.locked': (v) => {
      const m = Number(v.min) || 1;
      return m >= 90 ? `Too many tries. Please try again in about ${Math.ceil(m / 60)} hours.` : `Too many tries. Please wait ${m} min and try again.`;
    },
    'lock.opening': 'Opening your gift…',
    'lock.network': 'Could not reach the gift. Check your internet and try again.',
    'lock.digitAria': 'PIN digit {i} of {n}',
    'lock.inputAria': '{n}-digit PIN',

    'gate.dear': 'Dear {name},',
    'gate.text': 'Someone who loves you made this for you. Find a quiet minute and turn your sound on.',
    'gate.from': 'From {from}, with love',
    'gate.cta': 'Unwrap it',
    'gate.sound': 'Best with sound on',

    'page.loading': 'Getting your surprise ready…',
    'page.expiredTitle': 'This surprise has floated away',
    'page.expiredText': (v) => `Birthday surprises stay open for ${v.days ? `${v.days} days` : 'a limited time'}, and this one has ended. The love behind it hasn’t 💛`,
    'page.brokenTitle': 'This link seems broken',
    'page.brokenText': 'Check that the whole link was copied, or ask the person who sent it to share it again.',
    'page.pendingTitle': 'This surprise isn’t ready yet',
    'page.pendingText': 'It is still being wrapped. Try again in a little while.',
    'page.makeOwn': 'Make one for someone 🎂',
    'page.retry': 'Try again',
    'page.removedTitle': 'This surprise is no longer available',
    'page.removedText': 'It was taken down on request.',
    'page.footAria': 'About this service',
    'page.footPrivacy': 'Privacy',
    'page.footReport': 'Report a problem',
  },
  hi: {
    'common.mute': 'आवाज़ बंद करें',
    'common.unmute': 'आवाज़ चालू करें',

    'film.region': '{name} के लिए जन्मदिन का सरप्राइज़',
    'film.back': 'वापस',
    'film.backAria': 'एडिटिंग पर वापस जाएँ',
    'film.previewBadge': 'प्रीव्यू मोड',
    'film.tapAnywhere': 'आगे बढ़ने के लिए कहीं भी टैप करें',
    'film.continue': 'आगे बढ़ें',

    'lock.eyebrow': 'एक निजी तोहफ़ा',
    'lock.for': '{name} के लिए',
    'lock.forYou': 'आपके लिए',
    'lock.sub': '{from} ने इस तोहफ़े पर ताला लगाया है। खोलने के लिए {n} अंकों का PIN डालें।',
    'lock.subAnon': 'इस तोहफ़े पर ताला लगा है। खोलने के लिए {n} अंकों का PIN डालें।',
    'lock.ask': 'PIN नहीं पता? {from} से पूछ लीजिए।',
    'lock.askAnon': 'PIN नहीं पता? भेजने वाले से पूछ लीजिए।',
    'lock.hint': '{from} का इशारा:',
    'lock.open': 'तोहफ़ा खोलें',
    'lock.backToEdit': 'एडिट पर वापस',
    'lock.changePin': 'PIN बदलें',
    'lock.previewTag': 'प्रीव्यू',
    'lock.typeAll': 'पूरा {n} अंकों का PIN डालें।',
    'lock.wrong': 'यह PIN सही नहीं है। फिर से कोशिश करें।',
    'lock.wrongLeft': (v) => `यह PIN सही नहीं है। अभी ${v.n} कोशिश${v.n === 1 ? '' : 'ें'} और बाकी हैं।`,
    'lock.locked': (v) => {
      const m = Number(v.min) || 1;
      return m >= 90 ? `बहुत ज़्यादा कोशिशें हो गईं। करीब ${Math.ceil(m / 60)} घंटे बाद फिर कोशिश करें।` : `बहुत ज़्यादा कोशिशें हो गईं। ${m} मिनट रुककर फिर कोशिश करें।`;
    },
    'lock.opening': 'आपका तोहफ़ा खुल रहा है…',
    'lock.network': 'तोहफ़े तक पहुँच नहीं पाए। इंटरनेट देखकर फिर कोशिश करें।',
    'lock.digitAria': 'PIN का {i}वाँ अंक, कुल {n}',
    'lock.inputAria': '{n} अंकों का PIN',

    'gate.dear': 'प्रिय {name},',
    'gate.text': 'आपको बहुत चाहने वाले किसी ने यह आपके लिए बनाया है। थोड़ा सुकून का वक़्त निकालिए और आवाज़ चालू कर लीजिए।',
    'gate.from': '{from} की ओर से, ढेर सारे प्यार के साथ',
    'gate.cta': 'तोहफ़ा खोलें',
    'gate.sound': 'आवाज़ चालू रखने पर और भी मज़ा आएगा',

    'page.loading': 'आपका सरप्राइज़ तैयार हो रहा है…',
    'page.expiredTitle': 'यह सरप्राइज़ अब उड़ चुका है',
    'page.expiredText': (v) => `जन्मदिन के सरप्राइज़ ${v.days ? `${v.days} दिनों तक` : 'कुछ समय तक ही'} खुले रहते हैं, और यह वाला अब बंद हो गया है। पर इसके पीछे का प्यार नहीं 💛`,
    'page.brokenTitle': 'यह लिंक ठीक नहीं लग रहा',
    'page.brokenText': 'देख लीजिए कि पूरा लिंक कॉपी हुआ है, या भेजने वाले से इसे दोबारा भेजने को कहिए।',
    'page.pendingTitle': 'यह सरप्राइज़ अभी तैयार नहीं है',
    'page.pendingText': 'इसे अभी सजाया जा रहा है। थोड़ी देर बाद फिर कोशिश करें।',
    'page.makeOwn': 'किसी अपने के लिए बनाइए 🎂',
    'page.retry': 'फिर से कोशिश करें',
    'page.removedTitle': 'यह सरप्राइज़ अब उपलब्ध नहीं है',
    'page.removedText': 'अनुरोध पर इसे हटा दिया गया है।',
    'page.footAria': 'इस सेवा के बारे में',
    'page.footPrivacy': 'प्राइवेसी',
    'page.footReport': 'समस्या बताएँ',
  },
};
