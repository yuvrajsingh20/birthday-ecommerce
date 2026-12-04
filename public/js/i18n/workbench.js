/**
 * Strings for the builder's workbench (builder/workbench.js): the live box in the panel / phone band,
 * the "peek" button and full-screen sheet on short screens. The "Preview, not added" chip reuses
 * extras.preview from i18n/addons.js (the same words as the extras rows). Words printed ON the box
 * (FOR, turning 23, from Rahul, aka Chinu) live in i18n/box.js and follow the GIFT's language.
 * Hindi stays gender-neutral (आप-imperatives, passives). No emoji anywhere.
 * wb.sampleName: the name the gold-foil "See it" ghost shows before any name is typed (a name used for
 * anyone, in the gift's language).
 */
export default {
  en: {
    'wb.peek': 'See your box',
    'wb.peekTitle': 'Your box so far',
    'wb.peekHint': 'Drag to turn it a little',
    'wb.peekClose': 'Back to the form',
    'wb.sampleName': 'Kiran',
  },
  hi: {
    'wb.peek': 'अपना डिब्बा देखिए',
    'wb.peekTitle': 'अब तक बना आपका डिब्बा',
    'wb.peekHint': 'थोड़ा घुमाने के लिए खींचिए',
    'wb.peekClose': 'फ़ॉर्म पर लौटिए',
    'wb.sampleName': 'किरण',
  },
};
