/**
 * Strings for scene 2, "The bloom" (scene id: tree): the lidless box opens itself wall by wall, and the
 * recipient's name stands up out of the card.
 *
 * {name} is the recipient's first name, {n} their new age. The 3D scene reuses tree.eyebrow, tree.title
 * and tree.titleNoName (scenes3d/tree.js).
 * Hindi copy stays gender-neutral: the recipient is addressed as आप and verbs agree with
 * non-personal subjects (दिन, उम्र, साल, डिब्बा, दीवारें), never with the person.
 */
export default {
  en: {
    'tree.eyebrow': 'It’s officially your day',
    'tree.title': 'Happy Birthday, {name}',
    'tree.titleNoName': 'Happy Birthday!',
    'tree.age': '{n} looks lovely on you',
    'tree.noAge': 'Here’s to the year ahead',
    'tree.art': 'The box opens by itself: its walls fall open one by one, and your name stands up out of the card.',
  },
  hi: {
    'tree.eyebrow': 'आज का दिन आपका है',
    'tree.title': 'जन्मदिन मुबारक हो, {name}',
    'tree.titleNoName': 'जन्मदिन मुबारक हो!',
    'tree.age': '{n} साल की उम्र आप पर ख़ूब जँच रही है',
    'tree.noAge': 'आने वाले साल के नाम',
    'tree.art': 'डिब्बा अपने-आप खुलता है: एक-एक करके उसकी दीवारें खुलती हैं, और कार्ड से आपका नाम उठकर खड़ा हो जाता है।',
  },
};
