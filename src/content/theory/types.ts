// One space-separated token per pulse. A pulse lasts one beat unless division is given.
// 60 = middle C, 60+64+67 = simultaneous notes, - = rest, _ = extend previous sound.
// Prefix ! for an accent. Optional second voice after | uses the same timeline, starting at 0.
export type Example = {
  label: string;
  meter?: '2/4' | '3/4' | '4/4' | '6/8';
  score: string;
  bpm?: number; // default 96
  division?: number; // pulses per beat, default 1
  sound?: 'piano' | 'flute' | 'strings' | 'guitar' | 'bass';
  second?: 'piano' | 'flute' | 'strings' | 'guitar' | 'bass'; // default strings
};
export type TheoryLesson = {
  title: string;
  term: string;
  listen: string;
  explain: string;
  a: Example;
  b: Example;
  experiment: string;
  question: string;
  answer: string;
  distractor: string;
  why: string;
  mission: string;
};
