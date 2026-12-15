/**
 * Strings for the Christmas opening ("xtree"): the star, the letterboxed greeting and the lights.
 *
 * {name} recipient first name.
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
    'xtree.art': 'A Christmas tree made of little hearts, standing in the snow at night. Its strings of lights come on.',
    'xtree.wish': 'hang a star…',
    'xtree.merry': 'Merry',
    'xtree.christmas': 'Christmas',
    'xtree.sub': 'to someone worth the lights',
    'xtree.cardEyebrow': 'a tree that only lights up for you',
    'xtree.title': 'Merry Christmas, {name}',
    'xtree.titleNoName': 'Merry Christmas!',
    'xtree.litSub': (v) => (v.from ? `with love, from ${v.from}` : 'with love'),
    'xtree.next': 'Keep going ✨',
  },
  hi: {
    'xtree.eyebrow': 'कुछ प्यारा-सा, आपके लिए',
    'xtree.wait': 'इस पेड़ को अपने सितारे का इंतज़ार है',
    'xtree.hint': 'सितारे को खींचिए और छोड़िए',
    'xtree.further': 'थोड़ा और खींचिए',
    'xtree.starAria': 'सितारे को खींचकर पेड़ की चोटी तक पहुँचाइए',
    'xtree.art': 'रात में बर्फ़ के बीच खड़ा, नन्हे दिलों से बना एक क्रिसमस ट्री। उसकी लड़ियाँ जल उठती हैं।',
    'xtree.wish': 'एक सितारा टाँग दीजिए…',
    'xtree.merry': 'क्रिसमस',
    'xtree.christmas': 'मुबारक हो',
    'xtree.sub': 'आपको, जिनके लिए रोशनी जलती है',
    'xtree.cardEyebrow': 'यह पेड़ सिर्फ़ आपके लिए जगमगाता है',
    'xtree.title': 'क्रिसमस मुबारक हो, {name}',
    'xtree.titleNoName': 'क्रिसमस मुबारक हो!',
    'xtree.litSub': (v) => (v.from ? `ढेर सारा प्यार, ${v.from}` : 'ढेर सारा प्यार'),
    'xtree.next': 'आगे चलिए ✨',
  },
};
