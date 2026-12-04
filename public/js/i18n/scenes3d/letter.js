/**
 * Strings for the 3D scene 6, "The inland letter" (scene id: letter): the box's front inner wall folds
 * down; a kraft pocket on it holds a folded blue inland letter; tear its edges and it opens to be read.
 *
 * Reused from i18n/scenes/letter.js (same meaning): letter.title / letter.titleAnon and letter.sub /
 * letter.subAnon (the caption), letter.openAria (the open button), letter.aria / letter.ariaAnon (the
 * reading sheet), letter.greeting / letter.greetingAnon, letter.signoff, letter.signature /
 * letter.signatureAnon, letter.fallback / letter.fallbackAnon. From i18n/addons.js: addon.pet-name.dear
 * (the greeting with the pet name).
 *
 * letter3d.toWord is written by hand before the recipient's name on the letter's address side ("To:
 * Ananya" / "प्रति: अनन्या"). Hindi stays gender-neutral: आप-imperatives (खोलिए) and noun phrases.
 * "Inland letter" is अंतर्देशीय पत्र, the post office's own name for it. No emoji.
 */
export default {
  en: {
    'letter3d.hint': 'Tear it open',
    'letter3d.toWord': 'To:',
    'letter3d.art': 'The front wall of the box has folded down. A kraft pocket glued to it holds a folded blue inland letter with your name on it.',
    'letter3d.artOpen': 'The blue inland letter lies open on the folded-down wall, its torn edges beside it.',
    'letter3d.artPetals': 'Dried rose petals that fell out of it lie beside it.',
  },
  hi: {
    'letter3d.hint': 'किनारे फाड़कर खोलिए',
    'letter3d.toWord': 'प्रति:',
    'letter3d.art': 'डिब्बे की सामने वाली दीवार खुलकर नीचे आ गई है। उस पर चिपकी भूरे काग़ज़ की जेब में नीले रंग का एक मुड़ा हुआ अंतर्देशीय पत्र रखा है, जिस पर आपका नाम लिखा है।',
    'letter3d.artOpen': 'नीला अंतर्देशीय पत्र नीचे आई दीवार पर खुला रखा है, पास में उसके फटे हुए किनारे पड़े हैं।',
    'letter3d.artPetals': 'उसमें से गिरी गुलाब की सूखी पंखुड़ियाँ भी पास में पड़ी हैं।',
  },
};
