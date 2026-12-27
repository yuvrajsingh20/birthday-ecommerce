/**
 * Christmas wording for the creator's side: the builder, checkout and share sheet.
 *
 * "<key>@christmas" replaces the shared string on a Christmas page (core/i18n.js); everything not
 * listed here is the same as for a birthday. The tree.* and craft.tree/star/lights/plum strings
 * exist only for Christmas.
 *
 * Hindi follows i18n/builder.js: gender-neutral, with तुम in the lines the sender writes.
 */
import { linkLife } from '../core/limits.js';

export default {
  en: {
    'doc.title@christmas': 'Send a Christmas surprise 🎄',
    'doc.titleFor@christmas': '🎄 A surprise for {name}',

    'list.1@christmas': 'Who it’s for',
    'list.2@christmas': 'The tree',
    'list.3@christmas': 'The gifts',

    's1.title@christmas': 'Who’s the Christmas star?',
    's1.sub@christmas': 'You’re about to make someone’s Christmas unforgettable. Two names work too, like “Maa and Papa”.',

    's2.title@christmas': 'Pick their tree',
    's2.sub@christmas': '{name} will launch the star to the top, then the whole tree lights up.',
    's2.subAnon@christmas': 'They’ll launch the star to the top, then the whole tree lights up.',
    's2.err@christmas': 'Pick a tree to continue 🎄',
    'tree.classic': 'Evergreen',
    'tree.classic.d': 'Deep green, with warm gold lights',
    'tree.rose': 'Rose',
    'tree.rose.d': 'Pink, with lights in every colour',
    'tree.snow': 'White',
    'tree.snow.d': 'Snowy white, with red and gold lights',

    's3.title@christmas': 'Write the gifts',
    's3.sub@christmas': 'Santa will bring each line as a gift after the cake. What made this year better with them?',
    's3.subFilled@christmas': '{n} of 5 written. {name} will open them from Santa’s sleigh ✨',
    's3.ph1@christmas': 'e.g. You picked up every single call',
    's3.ph2@christmas': 'e.g. You make Mondays feel like Fridays',
    's3.ph3@christmas': 'e.g. You remembered my big interview',
    's3.ph4@christmas': 'e.g. Sunday chai is better with you',
    's3.ph5@christmas': 'e.g. You never let me give up',
    's3.chip1@christmas': 'Your laugh fixed my worst days',
    's3.chip2@christmas': 'You remembered every little thing',
    's3.chip3@christmas': 'You never let me give up',
    's3.chip4@christmas': 'Home feels like home because of you',
    's3.chip5@christmas': 'Every plan was better with you in it',
    's3.chip6@christmas': 'You picked up every time I called',
    's3.full@christmas': 'All 5 gifts are written ✨ Edit one to swap it.',
    's3.skip@christmas': 'The gifts are the best part ✨ Tap Continue again to skip them.',

    's5.title@christmas': 'Write your Christmas letter',
    's5.starter1@christmas': 'I don’t say it often enough, so here it is: thank you for this year. For every late-night call, every terrible joke, every time you showed up without being asked. I hope these days are slow and warm, and that the new year is as kind to you as you are to everyone else…',
    's5.starter2@christmas': 'Merry Christmas! I tried to find the perfect words and gave up, so here are the honest ones: this year was louder, warmer and better with you in it. Save me a slice of plum cake 🎄…',
    's5.cta@christmas': 'Light it up',

    'craft.tree': 'Decorating the {tree} tree 🎄',
    'craft.star': 'Polishing the star ⭐',
    'craft.lights': (v) => (v.n === 1 ? 'Wrapping 1 gift with your words ✨' : `Wrapping ${v.n} gifts with your words ✨`),
    'craft.plum': 'Baking the plum cake 🍰',
    'craft.letter@christmas': 'Sealing your letter in a red envelope 💌',

    'pay.heading@christmas': 'Christmas surprise for {name}',
    'pay.headingAnon@christmas': 'Your Christmas surprise',
    'pay.sendWa@christmas': 'Send my Wishora Christmas gift link on WhatsApp.',
    'pay.waSelfMsg@christmas': 'Your Wishora gift link for {name} is ready 🎄\n\n{url}\n\nTap Send to save it here. Forward it when you’re ready.',
    'pay.waSelfMsgAnon@christmas': 'Your Wishora gift link is ready 🎄\n\n{url}\n\nTap Send to save it here. Forward it when you’re ready.',
    'pay.rzpDescription@christmas': (v) => `Wishora: personalised Christmas surprise (${linkLife(v.days)})`,
    'nudge.title@christmas': '{name}’s Christmas surprise isn’t sent yet',
    'nudge.titleAnon@christmas': 'Your Christmas surprise isn’t sent yet',

    'share.headingAnon@christmas': 'Your Christmas surprise is ready!',
    'share.waMsg@christmas': 'Merry Christmas, {name} 🎄\n\nI made you a tree, but its lights are off. Only you can switch them on. Open it when you have a quiet minute, with sound on.\n\n{url}',
  },
  hi: {
    'doc.title@christmas': 'क्रिसमस का सरप्राइज़ भेजें 🎄',
    'doc.titleFor@christmas': '🎄 {name} के लिए सरप्राइज़',

    'list.1@christmas': 'किसके लिए',
    'list.2@christmas': 'पेड़',
    'list.3@christmas': 'तोहफ़े',

    's1.title@christmas': 'इस क्रिसमस का स्टार कौन है?',
    's1.sub@christmas': 'किसी का क्रिसमस यादगार बनाने की तैयारी शुरू! दो नाम भी लिखे जा सकते हैं, जैसे “माँ और पापा”।',

    's2.title@christmas': 'उनके लिए पेड़ चुनें',
    's2.sub@christmas': '{name} के हाथों सितारा चोटी तक पहुँचेगा, फिर पूरा पेड़ जल उठेगा।',
    's2.subAnon@christmas': 'उनके हाथों सितारा चोटी तक पहुँचेगा, फिर पूरा पेड़ जल उठेगा।',
    's2.err@christmas': 'आगे बढ़ने के लिए एक पेड़ चुनें 🎄',
    'tree.classic': 'सदाबहार',
    'tree.classic.d': 'गहरा हरा, सुनहरी रोशनी के साथ',
    'tree.rose': 'गुलाबी', // not रोज़: that reads as "daily"
    'tree.rose.d': 'हर रंग की रोशनी के साथ',
    'tree.snow': 'सफ़ेद',
    'tree.snow.d': 'बर्फ़ जैसा, लाल और सुनहरी रोशनी के साथ',

    's3.title@christmas': 'तोहफ़ों में अपनी बातें भरें',
    's3.sub@christmas': 'केक के बाद सांता हर बात एक तोहफ़े में लाएगा। उनके साथ से यह साल कैसे बेहतर बना?',
    's3.subFilled@christmas': '5 में से {n} तैयार। {name} उन्हें सांता की स्लेज से खोलेगा ✨',
    's3.ph1@christmas': 'जैसे, मेरा हर फ़ोन तुमने उठाया',
    's3.ph2@christmas': 'जैसे, तुम्हारे साथ सोमवार भी छुट्टी लगता है',
    's3.ph3@christmas': 'जैसे, तुम्हें मेरा इंटरव्यू तक याद रहा',
    's3.ph4@christmas': 'जैसे, रविवार की चाय तुम्हारे साथ ही अच्छी लगती है',
    's3.ph5@christmas': 'जैसे, तुमने मुझे कभी हार नहीं मानने दी',
    's3.chip1@christmas': 'तुम्हारी हँसी से बुरे दिन भी अच्छे हो गए',
    's3.chip2@christmas': 'तुम्हें मेरी हर छोटी बात याद रही',
    's3.chip3@christmas': 'तुमने मुझे कभी हार नहीं मानने दी',
    's3.chip4@christmas': 'तुमसे ही घर, घर जैसा लगता है',
    's3.chip5@christmas': 'तुम्हारे साथ हर प्लान मज़ेदार बन गया',
    's3.chip6@christmas': 'मेरा हर फ़ोन तुमने उठाया',
    's3.full@christmas': 'पाँचों तोहफ़े तैयार हैं ✨ बदलने के लिए किसी एक को एडिट करें।',
    's3.skip@christmas': 'तोहफ़े सबसे प्यारा हिस्सा हैं ✨ छोड़ना हो तो “आगे बढ़ें” फिर से दबाएँ।',

    's5.title@christmas': 'क्रिसमस की चिट्ठी लिखिए',
    's5.starter1@christmas': 'आज ये कहना ज़रूरी है: शुक्रिया, इस साल के लिए। हर देर रात की बात के लिए, हर बेतुके चुटकुले के लिए, हर उस पल के लिए जब बिना कहे तुम्हारा साथ मिला। दुआ है कि ये दिन सुकून से भरे हों, और नया साल तुम पर उतना ही मेहरबान रहे, जितना तुम्हारा दिल सब पर रहता है…',
    's5.starter2@christmas': 'क्रिसमस मुबारक! परफ़ेक्ट शब्द ढूँढने की बहुत कोशिश की, फिर सोचा सच्चे शब्द ही काफ़ी हैं: तुम्हारे साथ यह साल ज़्यादा रंगीन, ज़्यादा गर्मजोश और ज़्यादा प्यारा रहा। प्लम केक का एक टुकड़ा मेरे लिए बचाकर रखना 🎄…',
    's5.cta@christmas': 'रोशनी जलाएँ',

    'craft.tree': '{tree} पेड़ सज रहा है 🎄',
    'craft.star': 'सितारा चमकाया जा रहा है ⭐',
    'craft.lights': (v) => (v.n === 1 ? 'आपकी बात से 1 तोहफ़ा लपेटा जा रहा है ✨' : `आपकी बातों से ${v.n} तोहफ़े लपेटे जा रहे हैं ✨`),
    'craft.plum': 'प्लम केक बेक हो रहा है 🍰',
    'craft.letter@christmas': 'आपकी चिट्ठी लाल लिफ़ाफ़े में बंद हो रही है 💌',

    'pay.heading@christmas': '{name} के लिए क्रिसमस का सरप्राइज़',
    'pay.headingAnon@christmas': 'आपका क्रिसमस सरप्राइज़',
    'pay.sendWa@christmas': 'मेरा Wishora Christmas गिफ़्ट लिंक WhatsApp पर भेजें।',
    'pay.waSelfMsg@christmas': '{name} के लिए आपका Wishora गिफ़्ट लिंक तैयार है 🎄\n\n{url}\n\nयहाँ सेव करने के लिए Send दबाएँ। जब तैयार हों, आगे भेज दें।',
    'pay.waSelfMsgAnon@christmas': 'आपका Wishora गिफ़्ट लिंक तैयार है 🎄\n\n{url}\n\nयहाँ सेव करने के लिए Send दबाएँ। जब तैयार हों, आगे भेज दें।',
    'pay.rzpDescription@christmas': (v) => `Wishora: पर्सनलाइज़्ड क्रिसमस सरप्राइज़ (${linkLife(v.days, 'hi')})`,
    'nudge.title@christmas': '{name} का क्रिसमस सरप्राइज़ अभी भेजा नहीं गया',
    'nudge.titleAnon@christmas': 'आपका क्रिसमस सरप्राइज़ अभी भेजा नहीं गया',

    'share.headingAnon@christmas': 'आपका क्रिसमस सरप्राइज़ तैयार है!',
    'share.waMsg@christmas': 'क्रिसमस मुबारक हो, {name} 🎄\n\nआपके लिए एक पेड़ सजाया है, पर उसकी रोशनी अभी बंद है। वह सिर्फ़ आपके हाथों जलेगी। सुकून के पल में, आवाज़ चालू करके खोलिए।\n\n{url}',
  },
};
