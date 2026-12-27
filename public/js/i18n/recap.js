/**
 * Yearly-recap wording for the film, lock screen and gift pages.
 * "<key>@recap" replaces the shared string.
 */
import { linkLife } from '../core/limits.js';

export default {
  en: {
    'film.region@recap': 'Yearly recap for {name}',
    'gate.text@recap': 'Someone put your year on a record. Find a quiet minute and turn your sound on.',
    'gate.cta@recap': 'Play the record',
    'lock.eyebrow@recap': 'A private record',
    'lock.sub@recap': '{from} locked this recap. Enter the {n}-digit PIN to open it.',
    'lock.subAnon@recap': 'This recap is locked. Enter the {n}-digit PIN to open it.',
    'lock.open@recap': 'Open the recap',
    'page.loading@recap': 'Getting your recap ready…',
    'page.expiredTitle@recap': 'This record has stopped',
    'page.expiredText@recap': (v) => `This yearly recap was open for ${v.days ? linkLife(v.days) : 'a limited time'}, and now it has ended. The year behind it hasn’t.`,
    'page.makeOwn@recap': 'Make a recap for someone',

    'letter.title@recap': 'A letter from the year, {name}',
    'letter.titleAnon@recap': 'A letter from the year…',
    'letter.sub@recap': '{from} wrote you a letter from the year.',
    'letter.subAnon@recap': 'Someone wrote you a letter from the year.',
    'letter.fallback@recap': 'This year was better with you in it, {name}. Thank you for every ordinary day that somehow felt like a gift.',
    'letter.fallbackAnon@recap': 'This year was better with you in it. Thank you for every ordinary day that somehow felt like a gift.',

    'memories.title@recap': 'The photos you kept',
    'memories.sub@recap': (v) => (v.n === 1 ? 'one picture from the year' : 'swipe through the year'),

    'finale.happy@recap': 'Here’s',
    'finale.birthday@recap': 'to 2027',
    'finale.name@recap': '{name}',
    'finale.nameAnon@recap': 'to the year ahead',
    'finale.makeOwn@recap': 'Make a recap for someone',
    'finale.mascot@recap': 'Yearly recap. Tap to send up a spark',
    'finale.by@recap': 'Made with love, from the year — {from}',
    'finale.byAnon@recap': 'Made with love, from the year',
  },
  hi: {
    'film.region@recap': '{name} के लिए साल का रिकैप',
    'gate.text@recap': 'किसी ने आपका साल एक रिकॉर्ड पर रखा है। थोड़ा सुकून का वक़्त निकालिए और आवाज़ चालू कर लीजिए।',
    'gate.cta@recap': 'रिकॉर्ड चलाइए',
    'lock.eyebrow@recap': 'एक निजी रिकॉर्ड',
    'lock.sub@recap': '{from} ने इस रिकैप पर ताला लगाया है। खोलने के लिए {n} अंकों का PIN डालें।',
    'lock.subAnon@recap': 'इस रिकैप पर ताला लगा है। खोलने के लिए {n} अंकों का PIN डालें।',
    'lock.open@recap': 'रिकैप खोलें',
    'page.loading@recap': 'आपका रिकैप तैयार हो रहा है…',
    'page.expiredTitle@recap': 'यह रिकॉर्ड अब रुक चुका है',
    'page.expiredText@recap': (v) => `यह साल का रिकैप ${v.days ? linkLife(v.days, 'hi') : 'कुछ समय'} तक खुला था, और अब खत्म हो गया है। उसके पीछे वाला साल नहीं गया।`,
    'page.makeOwn@recap': 'किसी अपने के लिए रिकैप बनाइए',

    'letter.title@recap': 'साल की एक चिट्ठी, {name}',
    'letter.titleAnon@recap': 'साल की एक चिट्ठी…',
    'letter.sub@recap': '{from} ने साल की एक चिट्ठी लिखी है।',
    'letter.subAnon@recap': 'किसी ने साल की एक चिट्ठी लिखी है।',
    'letter.fallback@recap': '{name}, आपके साथ यह साल बेहतर रहा। हर साधारण दिन के लिए शुक्रिया, जो यूँ ही तोहफ़ा लग गया।',
    'letter.fallbackAnon@recap': 'आपके साथ यह साल बेहतर रहा। हर साधारण दिन के लिए शुक्रिया, जो यूँ ही तोहफ़ा लग गया।',

    'memories.title@recap': 'वे तस्वीरें जो रखी रहीं',
    'memories.sub@recap': (v) => (v.n === 1 ? 'साल की एक तस्वीर' : 'साल की तस्वीरें स्वाइप करके देखिए'),

    'finale.happy@recap': 'आगे',
    'finale.birthday@recap': '2027 की ओर',
    'finale.name@recap': '{name}',
    'finale.nameAnon@recap': 'आने वाले साल की ओर',
    'finale.makeOwn@recap': 'किसी अपने के लिए रिकैप बनाइए',
    'finale.mascot@recap': 'साल का रिकैप। टैप करके एक चमक भेजिए',
    'finale.by@recap': 'साल से, ढेर सारे प्यार के साथ — {from}',
    'finale.byAnon@recap': 'साल से, ढेर सारे प्यार के साथ',
  },
};
