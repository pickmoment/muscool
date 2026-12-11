export type LessonCategory = 'rhythm' | 'melody' | 'harmony' | 'structure' | 'production';
export type LessonUnitId =
  'rhythm-basics' | 'rhythm-making' | 'melody' | 'harmony' | 'structure' | 'production';
export type LessonContent = {
  id: string;
  title: string;
  description: string;
  minutes: number;
  bars: 1 | 2 | 4 | 8;
  objective: string;
  prediction: string;
  instruction: string;
  principle: [string, string];
  misconception: string;
  question: string;
  choices: [string, string];
  answer: 0 | 1;
  explanation: string;
  exercise: {
    parameter: string;
    settings: [string, string];
    task: string;
    steps: [string, string, string];
    reflection: string;
  };
};
export type Lesson = LessonContent & {
  unit: LessonUnitId;
  category: LessonCategory;
  number: string;
};
export type LessonUnit = {
  id: LessonUnitId;
  category: LessonCategory;
  title: string;
  description: string;
  connection: string;
  lessons: LessonContent[];
};
