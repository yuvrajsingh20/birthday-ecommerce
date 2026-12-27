/**
 * Mixtape-recap wording: checkout, share sheet, thank-you page, lock screen and gift pages.
 * On a mixtape page "<key>@mixtape" replaces "<key>@recap" and the shared string (core/i18n.js), so only
 * what would be wrong for a tape is here: it has no record and no song, and after payment only its
 * photos and captions can change. Its maker and its film have their own words.
 */
import { linkLife } from '../core/limits.js';

export default {
  en: {
    'doc.title@mixtape': 'Make a mixtape recap',
    'doc.titleFor@mixtape': 'A mixtape for {name}',

    'pay.eyebrow@mixtape': 'Your mixtape',
    'pay.recap@mixtape': 'Our 2026 mixtape',
    'pay.f5@mixtape': 'You can still change the photos and captions after payment. The names, the letter and your list for 2027 stay, so check them first.',
    'pay.heading@mixtape': 'Mixtape recap for {name}',
    'pay.headingAnon@mixtape': 'Your mixtape recap',
    'pay.waSelfMsg@mixtape': 'Your Wishora mixtape recap link for {name} is ready\n\n{url}\n\nTap Send to save it here. Forward it when you’re ready.',
    'pay.waSelfMsgAnon@mixtape': 'Your Wishora mixtape recap link is ready\n\n{url}\n\nTap Send to save it here. Forward it when you’re ready.',
    'pay.sendWa@mixtape': 'Send my Wishora mixtape recap link on WhatsApp.',
    'pay.rzpDescription@mixtape': (v) => `Wishora: personalised mixtape recap (${linkLife(v.days)})`,
    'nudge.title@mixtape': '{name}’s mixtape recap isn’t sent yet',
    'nudge.titleAnon@mixtape': 'Your mixtape recap isn’t sent yet',

    'sealed.edit@mixtape': 'Add or edit photos and captions',
    'share.sealed@mixtape': 'You can still change the photos and captions from this browser. The names, the letter and the list for 2027 stay as they are.',
    'share.headingAnon@mixtape': 'Your mixtape recap is ready!',
    'share.waMsg@mixtape': '{name}, I put our year on a mixtape. Open it when you have a quiet minute, with sound on.\n\n{url}',

    'film.region@mixtape': 'Mixtape recap for {name}',
    'gate.text@mixtape': 'Someone put your year on a mixtape. Find a quiet minute and turn your sound on.',
    'gate.cta@mixtape': 'Play the tape',
    'lock.eyebrow@mixtape': 'A private mixtape',
    'lock.sub@mixtape': '{from} locked this mixtape. Enter the {n}-digit PIN to open it.',
    'lock.subAnon@mixtape': 'This mixtape is locked. Enter the {n}-digit PIN to open it.',
    'lock.open@mixtape': 'Open the mixtape',
    'page.expiredTitle@mixtape': 'This tape has played to the end',
    'page.expiredText@mixtape': (v) => `This mixtape recap was open for ${v.days ? linkLife(v.days) : 'a limited time'}, and now it has ended. The year on it hasn’t.`,
  },
  hi: {
    'doc.title@mixtape': 'मिक्सटेप रिकैप बनाएँ',
    'doc.titleFor@mixtape': '{name} के लिए मिक्सटेप',

    'pay.eyebrow@mixtape': 'आपका मिक्सटेप',
    'pay.recap@mixtape': 'हमारा 2026 मिक्सटेप',
    'pay.f5@mixtape': 'पेमेंट के बाद भी तस्वीरें और कैप्शन बदले जा सकते हैं। नाम, चिट्ठी और 2027 की लिस्ट वैसी ही रहेंगी, इसलिए उन्हें पहले जाँच लें।',
    'pay.heading@mixtape': '{name} के लिए मिक्सटेप रिकैप',
    'pay.headingAnon@mixtape': 'आपका मिक्सटेप रिकैप',
    'pay.waSelfMsg@mixtape': '{name} के लिए आपका Wishora मिक्सटेप रिकैप लिंक तैयार है\n\n{url}\n\nयहाँ सेव करने के लिए Send दबाएँ। जब तैयार हों, आगे भेज दें।',
    'pay.waSelfMsgAnon@mixtape': 'आपका Wishora मिक्सटेप रिकैप लिंक तैयार है\n\n{url}\n\nयहाँ सेव करने के लिए Send दबाएँ। जब तैयार हों, आगे भेज दें।',
    'pay.sendWa@mixtape': 'मेरा Wishora मिक्सटेप रिकैप लिंक WhatsApp पर भेजें।',
    'pay.rzpDescription@mixtape': (v) => `Wishora: पर्सनलाइज़्ड मिक्सटेप रिकैप (${linkLife(v.days, 'hi')})`,
    'nudge.title@mixtape': '{name} का मिक्सटेप रिकैप अभी भेजा नहीं गया',
    'nudge.titleAnon@mixtape': 'आपका मिक्सटेप रिकैप अभी भेजा नहीं गया',

    'sealed.edit@mixtape': 'तस्वीरें और कैप्शन जोड़ें या बदलें',
    'share.sealed@mixtape': 'तस्वीरें और कैप्शन आप इसी ब्राउज़र से अब भी बदल सकते हैं। नाम, चिट्ठी और 2027 की लिस्ट वैसी ही रहेंगी।',
    'share.headingAnon@mixtape': 'आपका मिक्सटेप रिकैप तैयार है!',
    'share.waMsg@mixtape': '{name}, मैंने हमारा साल एक मिक्सटेप पर रखा है। सुकून के पल में, आवाज़ चालू करके खोलिए।\n\n{url}',

    'film.region@mixtape': '{name} के लिए मिक्सटेप रिकैप',
    'gate.text@mixtape': 'किसी ने आपका साल एक मिक्सटेप पर रखा है। थोड़ा सुकून का वक़्त निकालिए और आवाज़ चालू कर लीजिए।',
    'gate.cta@mixtape': 'टेप चलाइए',
    'lock.eyebrow@mixtape': 'एक निजी मिक्सटेप',
    'lock.sub@mixtape': '{from} ने इस मिक्सटेप पर ताला लगाया है। खोलने के लिए {n} अंकों का PIN डालें।',
    'lock.subAnon@mixtape': 'इस मिक्सटेप पर ताला लगा है। खोलने के लिए {n} अंकों का PIN डालें।',
    'lock.open@mixtape': 'मिक्सटेप खोलें',
    'page.expiredTitle@mixtape': 'यह टेप पूरा चल चुका है',
    'page.expiredText@mixtape': (v) => `यह मिक्सटेप रिकैप ${v.days ? linkLife(v.days, 'hi') : 'कुछ समय'} तक खुला था, और अब बंद हो गया है। इस पर रखा साल कहीं नहीं गया।`,
  },
};
