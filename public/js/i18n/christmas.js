/**
 * Christmas wording. Only the lines that differ from the birthday film live here, as
 * "<key>@christmas": the player looks for that first and falls back to the shared string, so the
 * birthday text is never touched.
 *
 * Hindi stays gender-neutral, like the rest of the film: आप, imperatives, noun phrases.
 */
import { linkLife } from '../core/limits.js';

export default {
  en: {
    'film.region@christmas': 'Christmas surprise for {name}',

    'gate.text@christmas': 'Someone put up a tree for you, and its lights are still off. Find a quiet minute and turn your sound on.',
    'page.expiredTitle@christmas': 'The lights on this tree are off now',
    'page.expiredText@christmas': (v) => `This Christmas surprise was open for ${v.days ? linkLife(v.days) : 'a limited time'}, and now it has ended. The love behind it hasn’t 💛`,
    'page.makeOwn@christmas': 'Make a tree for someone 🎄',

    'cake.title@christmas': 'Now, the plum cake 🎄',
    'cake.building@christmas': 'Soaked for weeks, baked just for you…',
    'cake.happy@christmas': 'Merry Christmas, {name}!',
    'cake.happyAnon@christmas': 'Merry Christmas to you!',
    'cake.hitIdle@christmas': 'Plum cake',
    'cake.hitLight@christmas': 'Plum cake. Light the next candle',
    'cake.pour': 'Press & hold to pour the icing',
    'cake.hitPour': 'Plum cake. Press and hold to pour the icing',
    'cake.light@christmas': (v) => (v.n === v.total ? 'Slide across the candles to light them' : `${v.n} more to light`),
    'cake.allLit@christmas': 'All lit. Someone’s on the way…',
    'cake.cut@christmas': 'Slide the knife down to cut the first slice',
    'cake.sliced@christmas': 'You found the lucky coin! A good year is on its way.',
    'cake.hitCut@christmas': 'Plum cake. Cut the first slice',

    'memories.title@christmas': 'This year, in lights',

    'letter.sub@christmas': 'We wrote you a letter.',
    'letter.subAnon@christmas': 'We wrote you a letter.',
    'letter.fallback@christmas': 'Merry Christmas, {name}! I hope these days are slow and warm, with good food, long calls and no alarms. Thank you for being you. Sending you so much love 💛',
    'letter.fallbackAnon@christmas': 'Merry Christmas! I hope these days are slow and warm, with good food, long calls and no alarms. Thank you for being you. Sending you so much love 💛',

    'video.aria@christmas': 'A Christmas video of a kitten in a Santa hat',

    'finale.happy@christmas': 'Merry',
    'finale.birthday@christmas': 'Christmas',
    'finale.nameAnon@christmas': 'to you! 🎄',
    'finale.makeOwn@christmas': (v) => (v.from ? `Make ${v.from} a tree too 🎄` : 'Make a tree for someone 🎄'),
    'finale.makeOwnAria@christmas': (v) => (v.from ? `Make ${v.from} a tree too (opens in a new tab)` : 'Make a tree for someone (opens in a new tab)'),
    'finale.mascot@christmas': 'Cat in a Santa hat. Tap to make it dance',
  },
  hi: {
    'film.region@christmas': '{name} के लिए क्रिसमस का सरप्राइज़',

    'gate.text@christmas': 'किसी ने आपके लिए एक पेड़ सजाया है, और उसकी रोशनी अभी बंद है। थोड़ा सुकून का वक़्त निकालिए और आवाज़ चालू कर लीजिए।',
    'page.expiredTitle@christmas': 'इस पेड़ की रोशनी अब बंद हो चुकी है',
    'page.expiredText@christmas': (v) => `यह क्रिसमस का सरप्राइज़ ${v.days ? `${linkLife(v.days, 'hi')} तक` : 'कुछ समय तक ही'} खुला था, और अब बंद हो गया है। पर इसके पीछे का प्यार नहीं 💛`,
    'page.makeOwn@christmas': 'किसी अपने के लिए एक पेड़ बनाइए 🎄',

    'cake.title@christmas': 'अब बारी प्लम केक की 🎄',
    'cake.building@christmas': 'ओवन से ताज़ा प्लम केक, ख़ास आपके लिए…',
    'cake.happy@christmas': 'क्रिसमस मुबारक हो, {name}!',
    'cake.happyAnon@christmas': 'आपको क्रिसमस मुबारक हो!',
    'cake.hitIdle@christmas': 'प्लम केक',
    'cake.hitLight@christmas': 'प्लम केक। अगली मोमबत्ती जलाइए',
    'cake.pour': 'आइसिंग डालने के लिए केक को दबाकर रखिए',
    'cake.hitPour': 'प्लम केक। आइसिंग डालने के लिए दबाकर रखिए',
    'cake.light@christmas': (v) => (v.n === v.total ? 'मोमबत्तियों पर उँगली फेरकर उन्हें जलाइए' : v.n === 1 ? 'बस एक और' : `अभी ${v.n} और`),
    'cake.allLit@christmas': 'सब जल उठीं। कोई आ रहा है…',
    'cake.cut@christmas': 'पहला टुकड़ा काटने के लिए चाकू को नीचे खींचिए',
    'cake.sliced@christmas': 'आपके टुकड़े में किस्मत वाला सिक्का निकला! आने वाला साल बहुत अच्छा रहेगा।',
    'cake.hitCut@christmas': 'प्लम केक। पहला टुकड़ा काटिए',

    'memories.title@christmas': 'यह साल, रोशनी में',

    'letter.sub@christmas': 'हमने आपके लिए एक चिट्ठी लिखी है।',
    'letter.subAnon@christmas': 'हमने आपके लिए एक चिट्ठी लिखी है।',
    'letter.fallback@christmas': 'क्रिसमस मुबारक हो, {name}! दुआ है कि ये दिन सुकून और गर्माहट से भरे हों, अच्छा खाना हो, लंबी बातें हों और कोई अलार्म न हो। आपको बहुत सारा प्यार 💛',
    'letter.fallbackAnon@christmas': 'क्रिसमस मुबारक हो! दुआ है कि ये दिन सुकून और गर्माहट से भरे हों, अच्छा खाना हो, लंबी बातें हों और कोई अलार्म न हो। आपको बहुत सारा प्यार 💛',

    'video.aria@christmas': 'सांता की टोपी वाली बिल्ली का क्रिसमस वीडियो',

    'finale.happy@christmas': 'क्रिसमस',
    'finale.birthday@christmas': 'मुबारक हो',
    'finale.nameAnon@christmas': 'आपको! 🎄',
    'finale.makeOwn@christmas': (v) => (v.from ? `${v.from} के लिए भी एक बनाइए 🎄` : 'किसी अपने के लिए भी एक बनाइए 🎄'),
    'finale.makeOwnAria@christmas': (v) => (v.from ? `${v.from} के लिए भी एक बनाइए (नए टैब में खुलेगा)` : 'किसी अपने के लिए भी एक बनाइए (नए टैब में खुलेगा)'),
    'finale.mascot@christmas': 'सांता की टोपी वाली बिल्ली। टैप करके इसे नचाइए',
  },
};
