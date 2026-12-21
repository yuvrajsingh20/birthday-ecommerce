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
    'xtree.starAria': 'Throw the star to the top of the tree',
    'xtree.art': 'A dark Christmas tree standing in the snow at night, waiting for its star. After the star lands, the lights come on.',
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
    'xtree.starAria': 'सितारे को पेड़ की चोटी पर फेंकिए',
    'xtree.art': 'रात में बर्फ़ के बीच खड़ा एक क्रिसमस ट्री, अपने सितारे का इंतज़ार करता हुआ। सितारा पहुँचने के बाद उसकी लड़ियाँ जल उठती हैं।',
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
