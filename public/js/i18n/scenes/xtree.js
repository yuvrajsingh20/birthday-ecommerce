/**
 * Strings for the Christmas opening ("xtree"): the star, the greeting and the ornaments.
 *
 * {name} recipient first name, {n} a number (in xtree.sub and xtree.outro: how many reasons there are).
 * Hindi notes: the recipient is addressed as आप and nothing inflects for anyone's gender. The
 * greeting is "क्रिसमस मुबारक हो", not "मेरी क्रिसमस": before a name, मेरी also reads as "my".
 */
export default {
  en: {
    'xtree.eyebrow': 'a little something, for you',
    'xtree.wait': 'This tree is missing its star',
    'xtree.hint': 'pull the star back & let go',
    'xtree.further': 'pull a little further',
    'xtree.starAria': 'Pull back the star and send it to the top of the tree',
    'xtree.art': 'A Christmas tree made of little hearts, standing in the snow at night. Its strings of lights come on one by one.',
    'xtree.cardEyebrow': 'a tree that only lights up for you',
    'xtree.title': 'Merry Christmas, {name}',
    'xtree.titleNoName': 'Merry Christmas!',
    'xtree.sub': (v) => (v.n === 1
      ? `${v.from ? `${v.from} hid a note in the ornament.` : 'There’s a note in the ornament.'} Tap it to open.`
      : `${v.from ? `${v.from} hid a note in every ornament.` : 'There’s a note in every ornament.'} Tap them open.`),
    'xtree.subNone': 'may your whole year glow like this ✨',
    'xtree.litSub': (v) => (v.from ? `with love, from ${v.from}` : 'with love'),
    'xtree.ballAria': 'Open ornament {n}',
    'xtree.ballOpenAria': 'Ornament {n}, lit',
    'xtree.outro': (v) => (v.n === 1 ? 'This light is because of you' : 'Every light here is because of you'),
    'xtree.next': 'Keep going ✨',
  },
  hi: {
    'xtree.eyebrow': 'कुछ प्यारा-सा, आपके लिए',
    'xtree.wait': 'इस पेड़ को अपने सितारे का इंतज़ार है',
    'xtree.hint': 'सितारे को खींचिए और छोड़िए',
    'xtree.further': 'थोड़ा और खींचिए',
    'xtree.starAria': 'सितारे को खींचकर पेड़ की चोटी तक पहुँचाइए',
    'xtree.art': 'रात में बर्फ़ के बीच खड़ा, नन्हे दिलों से बना एक क्रिसमस ट्री। उसकी लड़ियाँ एक-एक करके जल उठती हैं।',
    'xtree.cardEyebrow': 'यह पेड़ सिर्फ़ आपके लिए जगमगाता है',
    'xtree.title': 'क्रिसमस मुबारक हो, {name}',
    'xtree.titleNoName': 'क्रिसमस मुबारक हो!',
    'xtree.sub': (v) => (v.n === 1
      ? `इस सजावट में ${v.from ? `${v.from} की` : 'आपके लिए'} एक बात छिपी है। टैप करके खोलिए।`
      : `हर सजावट में ${v.from ? `${v.from} की` : 'आपके लिए'} एक बात छिपी है। टैप करके खोलिए।`),
    'xtree.subNone': 'आपका पूरा साल इसी तरह जगमगाता रहे ✨',
    'xtree.litSub': (v) => (v.from ? `ढेर सारा प्यार, ${v.from}` : 'ढेर सारा प्यार'),
    'xtree.ballAria': 'सजावट {n} खोलें',
    'xtree.ballOpenAria': 'सजावट {n}, रोशन है',
    'xtree.outro': (v) => (v.n === 1 ? 'यह रोशनी आपकी वजह से है' : 'यहाँ की हर रोशनी आपकी वजह से है'),
    'xtree.next': 'आगे चलिए ✨',
  },
};
