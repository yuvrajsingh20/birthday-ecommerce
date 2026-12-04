/**
 * Strings for the 3D scene 4, paper balloons on the box's north panel (scene id: balloons): pop each
 * card balloon; its halves fall on the panel and the folded chit inside lands and opens with a reason.
 *
 * Reused from i18n/scenes/balloons.js (same meaning): balloons.title (the caption), balloons.popAria
 * (each balloon's button), balloons.next (the continue button).
 * Placeholders: {n} the reason's number (in the order they were found) or the number of balloons,
 * {name} the recipient's first name, {age} the age.
 * Hindi stays gender-neutral: noun phrases and verbs that agree with वजह / बात / गुब्बारे, never with
 * the person. No emoji.
 */
export default {
  en: {
    'balloons3d.sub': (v) => (v.n === 1 ? 'It has a reason folded inside' : 'Each one has a reason folded inside'),
    'balloons3d.label': 'Reason no. {n}',
    'balloons3d.outro': (v) => (v.n === 1 ? 'Every word of it is true' : 'Every one of them is true'),
    'balloons3d.list': 'Reasons',
    'balloons3d.art': (v) => (v.n === 1
      ? 'The back wall of the box has folded down. A paper balloon stands on a folded kraft spring, a slip of paper tucked into its seam.'
      : 'The back wall of the box has folded down. Paper balloons stand on folded kraft springs, each with a slip of paper tucked into its seam.'),
    'balloons3d.foil': (v) => {
      if (v.name && v.age) return `Silver foil letters of ${v.name} and a gold ${v.age} float beside the box, tied to its corner.`;
      if (v.name) return `Silver foil letters of ${v.name} float beside the box, tied to its corner.`;
      return `A gold foil ${v.age} floats beside the box, tied to its corner.`;
    },
  },
  hi: {
    'balloons3d.sub': (v) => (v.n === 1 ? 'इसमें एक वजह मुड़ी रखी है' : 'हर गुब्बारे में एक वजह मुड़ी रखी है'),
    'balloons3d.label': 'वजह नं. {n}',
    'balloons3d.outro': (v) => (v.n === 1 ? 'इसका एक-एक शब्द सच है' : 'हर एक बात सच है'),
    'balloons3d.list': 'वजहें',
    'balloons3d.art': (v) => (v.n === 1
      ? 'डिब्बे की पिछली दीवार खुलकर नीचे आ गई है। मुड़े हुए भूरे काग़ज़ की स्प्रिंग पर काग़ज़ का एक गुब्बारा खड़ा है, उसकी सिलाई में काग़ज़ की एक पर्ची फँसी है।'
      : 'डिब्बे की पिछली दीवार खुलकर नीचे आ गई है। मुड़े हुए भूरे काग़ज़ की स्प्रिंगों पर काग़ज़ के गुब्बारे खड़े हैं, हर एक की सिलाई में काग़ज़ की एक पर्ची फँसी है।'),
    'balloons3d.foil': (v) => {
      if (v.name && v.age) return `डिब्बे के पास ${v.name} के चाँदी जैसे फ़ॉइल अक्षर और सुनहरा ${v.age} हवा में हैं, डिब्बे के कोने से बँधे हुए।`;
      if (v.name) return `डिब्बे के पास ${v.name} के चाँदी जैसे फ़ॉइल अक्षर हवा में हैं, डिब्बे के कोने से बँधे हुए।`;
      return `डिब्बे के पास सुनहरा फ़ॉइल ${v.age} हवा में है, डिब्बे के कोने से बँधा हुआ।`;
    },
  },
};
