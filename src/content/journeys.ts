export type Course = 'call' | 'walk' | 'scene' | 'window' | 'solo';
export type Topic =
  | 'pulse'
  | 'motif'
  | 'accent'
  | 'answer'
  | 'divide'
  | 'sync'
  | 'chord'
  | 'bass'
  | 'contrast'
  | 'range'
  | 'vary'
  | 'space'
  | 'ending'
  | 'balance'
  | 'finish';

export type Scene = {
  topic: Topic;
  label: string;
  title: string;
  task: string;
  term: string;
  theory: string;
  hint: string;
  listen: [string, string];
  challenge: string;
  stage: number;
};

// Each project scene revisits one experiment from the foundation course.
export const sceneLesson: Record<Topic, string> = {
  pulse: 'pulse',
  motif: 'motif',
  accent: 'backbeat',
  answer: 'question-answer',
  divide: 'subdivision',
  sync: 'syncopation',
  chord: 'chord-tones',
  bass: 'bass-role',
  contrast: 'sections',
  range: 'contour',
  vary: 'repetition-contrast',
  space: 'intro-ending',
  ending: 'complete-piece',
  balance: 'balance',
  finish: 'timbre',
};
export type Plan = {
  id: Course;
  title: string;
  brief: string;
  bars: string;
  cover: number;
  focus: string;
  review: string;
  steps: Scene[];
};
const finish: Scene = {
  topic: 'finish',
  label: '완성',
  title: '눈을 감고 한 번 더 들어보세요',
  task: '마무리 편집기에서 같은 가락을 건반과 종으로 바꿔 들어보세요. 장면에 어울리는 음색을 고르고 ‘내 곡 듣기’로 끝까지 확인하세요.',
  term: '음색',
  theory:
    '같은 높이와 길이의 음도 악기마다 다르게 들려요. 소리가 시작하고 사라지는 모습, 함께 울리는 높은 성분이 그 악기의 음색을 만들어요.',
  hint: '같은 가락을 건반과 종으로 들어보세요. 여운이 다음 음에 닿는 방식이 어떻게 달라지나요?',
  listen: ['건반', '종'],
  challenge: '다른 악기로도 내 가락을 바로 알아볼 수 있나요?',
  stage: 3,
};
const foundations: Plan[] = [
  {
    id: 'call',
    title: '내 이름을 부르는 가락',
    brief: '누군가를 부르고 대답하는 짧은 음악 인사말을 만들어요.',
    bars: '4마디',
    cover: 0,
    focus: '박 · 동기 · 강약 · 끝맺음',
    review:
      '다른 이름을 부르는 가락이에요. 한 번은 더 이어 가고 싶게, 한 번은 멈추고 싶게 대답해 보세요.',
    steps: [
      {
        topic: 'pulse',
        label: '말과 리듬',
        title: '말의 리듬을 첫 마디에 놓아 보세요',
        task: '멜로디의 미 줄에서 1·5·13칸에 ‘여·기·봐’를 놓아 보세요. ‘이 마디 듣기’로 3박의 쉼을 들어보세요.',
        term: '박과 리듬',
        theory:
          '발걸음처럼 일정하게 짚는 시간이 박이에요. 4/4박자는 네 박을 한 마디로 묶어요. 그 위에 소리가 나고 쉬는 모양이 리듬이에요. 한 마디를 16칸으로 나눈 4/4에서는 한 박이 네 칸이에요.',
        hint: '마지막 막대의 오른쪽 끝을 늘려 ‘봐’를 길게 남겨 보세요. 막대가 없는 곳은 쉼이에요.',
        listen: ['네 박', '말하듯이'],
        challenge: '마지막 음을 앞당기면 쉬는 자리가 어떻게 달라지나요?',
        stage: 0,
      },
      {
        topic: 'motif',
        label: '높낮이',
        title: '어느 음절을 높여 볼까요?',
        task: '말의 높낮이대로 막대 가운데를 위아래로 끌어 보세요. 눈을 감고 다시 부를 수 있는 짧은 가락을 남겨요.',
        term: '동기와 음높이',
        theory:
          '다시 들었을 때 알아볼 수 있는 짧은 음악 생각을 동기라고 해요. 음높이가 오르내리는 모양과 리듬이 함께 단서가 돼요.',
        hint: '첫 음은 미로 두고 한 음만 솔로 올려 보세요. 좌우 위치를 그대로 두면 리듬은 같아요.',
        listen: ['한 높이', '한 음 올리기'],
        challenge: '첫 음을 그대로 두고 다른 음절이 들뜨게 불러 보세요.',
        stage: 0,
      },
      {
        topic: 'accent',
        label: '강약',
        title: '어디에 힘을 줄까요?',
        task: '멜로디에서 강조할 음의 위쪽 손잡이를 올려 보세요. ‘이 마디 듣기’로 힘이 들어간 음이 어디인지 들어보세요.',
        term: '박의 강약과 악센트',
        theory:
          '4/4박자의 첫째 박은 마디의 시작, 셋째 박은 뒤쪽 두 박의 시작이에요. 이 관계를 강–약–중강–약이라고 해요. 음의 세기는 자유롭게 정해요. 한 음을 두드러지게 하는 악센트는 박 사이에도 줄 수 있어요.',
        hint: '같은 음의 위쪽 손잡이를 내려 약하게 만들고, 옆 음의 손잡이를 올려 보세요. 음을 옮기지 않아도 강조가 달라져요.',
        listen: ['셋째 박에', '반 박 먼저'],
        challenge: '다른 가락에서 넷째 박 직전에 힘을 주려면 어떻게 할까요?',
        stage: 0,
      },
      {
        topic: 'answer',
        label: '대답',
        title: '어떻게 대답하면 좋을까요?',
        task: '빈 마디에 가락을 이어 놓으세요. 2마디 끝을 레로, 4마디 끝을 도로 바꾼 뒤 곡을 들어보세요.',
        term: '으뜸음과 질문·응답',
        theory:
          '돌아온 느낌을 주는 중심음을 으뜸음이라고 해요. 다장조에서는 도예요. 같은 시작에 다른 끝을 붙이면 묻고 답하는 것처럼 들릴 수 있어요. 마지막 화음에 따라서도 느낌이 달라져요.',
        hint: '다른 마디가 비어 있으면 1마디에서 ‘이 멜로디를 구간 전체에 복사’를 써 보세요. 2마디와 4마디에서 마지막 막대를 위아래로 옮겨 끝음을 다르게 만들어요.',
        listen: ['레로 끝내기', '도로 끝내기'],
        challenge: '다른 이름으로 다시 부르고, 이번에는 쉼으로 대답해 보세요.',
        stage: 0,
      },
      finish,
    ],
  },
  {
    id: 'walk',
    title: '같은 길, 다른 걸음',
    brief: '혼자 걷다가 친구를 만나는 순간을 반주로 표현해요.',
    bars: '8마디',
    cover: 2,
    focus: '드럼 · 당김음 · 화음 · 베이스',
    review:
      '이번에는 함께 걷다가 혼자 남게 되었어요. 멜로디가 같아도 장면이 바뀌는 순간이 들리게 해 보세요.',
    steps: [
      {
        topic: 'divide',
        label: '발걸음',
        title: '발은 그대로, 손은 두 배로',
        task: '드럼 편집기에서 칫 줄의 3·7·11·15칸을 켜고 ‘이 마디 듣기’를 눌러 보세요. 칫은 촘촘해져도 쿵 사이의 간격은 같아요.',
        term: '빠르기와 박 나누기',
        theory:
          'BPM은 1분 동안 짚는 박의 수예요. 각 박 사이에 소리를 더하면 한 박이 더 잘게 나뉘어요. 소리가 많아져도 BPM은 그대로예요.',
        hint: '쿵은 1·9칸, 칫은 1·5·9·13칸에서 시작해요. 칫을 3·7·11·15칸에도 넣어 보세요.',
        listen: ['한 박에 한 번', '한 박에 두 번'],
        challenge: '쿵을 그대로 두고 칫만으로 여유로운 걸음을 만드세요.',
        stage: 1,
      },
      {
        topic: 'sync',
        label: '당김음',
        title: '한발 먼저 디뎌 볼까요?',
        task: '드럼 편집기에서 쿵 줄의 9칸을 끄고 7칸을 켜세요. ‘이 마디 듣기’로 쿵이 짝과 어떻게 엇갈리는지 들어보세요.',
        term: '백비트와 당김음',
        theory:
          '둘째와 넷째 박을 강조하는 리듬을 백비트라고 해요. 예상한 강한 자리 대신 그 사이에 힘이 실리는 당김음을 함께 써 볼 수 있어요.',
        hint: '짝은 5·13칸에 둬요. 9칸의 쿵을 끄고 7칸에 넣어 보세요. 리듬이 마음에 들면 네 마디에 복사해요.',
        listen: ['박 위의 쿵', '앞당긴 쿵'],
        challenge: '같은 원리로 다른 박을 앞당겨 보세요.',
        stage: 1,
      },
      {
        topic: 'chord',
        label: '화음',
        title: '같은 미가 다르게 들리나요?',
        task: '선택한 마디의 코드를 C와 Am으로 번갈아 바꾸고, ‘이 마디 듣기’로 가락의 느낌을 비교해 보세요.',
        term: '화음과 화음 진행',
        theory:
          '여러 음이 함께 울리면 화음이 돼요. C는 도·미·솔, Am은 라·도·미로 이루어져요. 미가 둘 다에 들어가도 주변 음이 달라요. 화음이 이어지는 순서를 화음 진행이라고 해요.',
        hint: '화음의 차이가 잘 들리도록 베이스를 꺼 보세요. 네 마디에 화음을 붙이려면 C–Am–F–G에서 시작해도 좋아요.',
        listen: ['미와 C', '미와 Am'],
        challenge: '같은 끝음이 다른 느낌을 주는 화음 두 개를 찾아보세요.',
        stage: 1,
      },
      {
        topic: 'bass',
        label: '베이스',
        title: '가장 낮은 소리를 따라가세요',
        task: '코드를 고른 뒤 ‘이 구간에 낮은 베이스 넣기’를 켜고 껐다 들어보세요. 코드가 바뀔 때 가장 낮은 음이 어디로 움직이는지 들어보세요.',
        term: '근음과 베이스',
        theory:
          '화음의 기준이 되는 음을 근음이라고 해요. 베이스는 낮은 음역의 움직임을 맡아요. 4/4에서는 첫째와 셋째 박에 코드의 근음을 낮게 연주해요.',
        hint: '코드가 있어야 베이스가 들려요. 낮은 소리가 묻히면 화음 음량을 조금 줄여 보세요.',
        listen: ['화음만', '베이스 추가'],
        challenge: '베이스만 듣고 화음이 바뀌는 마디를 짚어 보세요.',
        stage: 1,
      },
      {
        topic: 'contrast',
        label: '만남',
        title: '다섯째 마디에 친구가 나타나요',
        task: '곡 구성에서 ‘반복’으로 주제 구간을 붙이세요. 두 구간이 이미 있다면 뒤쪽을 고르세요. 뒤 구간의 반주 하나를 바꾸고 이어 들어보세요.',
        term: '반복과 대비',
        theory:
          '가락이 반복되면 같은 곡이라는 단서가 생겨요. 그 위에서 다른 소리가 들어오거나 빠지면 구간 사이의 대비가 또렷해져요.',
        hint: '뒤 구간을 선택하고 ‘음 바꾸기’를 누르세요. ‘드럼’ 탭에서 칫을 덜어 낸 뒤 구간이 바뀌는 마디를 이어 들어보세요.',
        listen: ['같은 걸음', '뒤에서 변화'],
        challenge: '친구와 헤어지는 장면이라면 어디를 바꿀까요?',
        stage: 2,
      },
      finish,
    ],
  },
  {
    id: 'scene',
    title: '한 장면을 위한 음악',
    brief: '기억하고 싶은 순간을 정하고, 시작부터 여운까지 설계해요.',
    bars: '8~16마디',
    cover: 1,
    focus: '음역 · 변주 · 전환 · 소리 균형',
    review: '새 장면을 하나 정하고 가장 기억시키고 싶은 네 마디부터 시작해 보세요.',
    steps: [
      {
        topic: 'range',
        label: '절정',
        title: '가장 기억시키고 싶은 순간은?',
        task: '멜로디 편집기에서 짧은 가락을 네 마디에 펼쳐 보세요. 셋째 마디의 한 음만 높이 옮겨 절정을 만들어 보세요.',
        term: '음역과 절정',
        theory:
          '가장 낮은 음부터 가장 높은 음까지 걸치는 범위를 음역이라고 해요. 높은 음을 한 곳에만 아껴 두면 그 순간이 도드라질 수 있어요.',
        hint: '첫 마디에 가락을 놓고 복사한 뒤 셋째 마디의 한 음만 높은 도로 올려 보세요.',
        listen: ['같은 높이', '한 음만 높게'],
        challenge: '더 낮은 음으로도 한순간을 강조할 수 있나요?',
        stage: 0,
      },
      {
        topic: 'vary',
        label: '앞 장면',
        title: '절정까지 어떻게 다가갈까요?',
        task: '곡 구성에서 절정 구간을 골라 ‘도입’을 붙이세요. 도입과 절정을 이어 들으며 같은 가락의 단서가 들리는지 확인하세요.',
        term: '변주',
        theory:
          '같은 재료의 일부를 바꾸어 다시 들려주는 방법을 변주라고 해요. 리듬을 남기고 한두 음의 높이를 바꾸거나, 반대로 음을 두고 리듬을 바꿔요.',
        hint: '도입을 앞에 붙여 보세요. 그대로 복사한 구간을 앞으로 옮겨 몇 음만 바꿔도 돼요.',
        listen: ['그대로 반복', '끝만 바꾸기'],
        challenge: '같은 단서를 남기고 전혀 다른 앞 장면을 만들어 보세요.',
        stage: 2,
      },
      {
        topic: 'space',
        label: '전환',
        title: '어디에서 숨을 쉴까요?',
        task: '곡 구성에서 앞 구간을 고르고 ‘음 바꾸기’를 누르세요. 마지막 마디의 드럼 줄에서 13~16칸을 비우고 두 구간을 이어 들어보세요.',
        term: '쉼과 전환',
        theory:
          '소리가 멈춰도 박은 이어져요. 다음 소리 직전에 한 파트가 쉬면 기다리는 느낌이 생기고 뒤의 첫 음이 잘 들릴 수 있어요.',
        hint: '앞 구간의 마지막 마디에서 칫을 덜어 보세요. 멜로디도 비울 때는 앞에서 이어 오는 긴 음도 확인해요.',
        listen: ['채운 한 박', '비운 한 박'],
        challenge: '다음 멜로디의 첫 음을 미리 들려주는 전환도 만들어 보세요.',
        stage: 1,
      },
      {
        topic: 'ending',
        label: '마무리',
        title: '처음으로 돌아갈까요?',
        task: '곡 구성에서 ‘마무리’를 붙이고 ‘음 바꾸기’로 마지막 가락을 열어 보세요. 마지막 음의 길이를 조절하고 곡의 끝을 들어보세요.',
        term: '곡의 형식과 종결',
        theory:
          '구간을 배열한 모습이 곡의 형식이에요. A–B–A처럼 처음 재료가 되돌아오면 익숙한 느낌을 줘요. 마지막 음의 길이나 그 아래의 화음도 끝맺음에 영향을 줘요.',
        hint: '끝에 마무리를 추가하거나 마지막 음의 오른쪽 끝을 늘려 보세요. 여덟 마디에서 끝내도 좋아요.',
        listen: ['짧은 끝', '긴 끝'],
        challenge: '마지막 화음만 바꾸면 끝난 느낌이 어떻게 달라지나요?',
        stage: 2,
      },
      {
        topic: 'balance',
        label: '균형',
        title: '무슨 소리가 가려졌나요?',
        task: '마무리 편집기에서 드럼이나 화음 음량을 조금 내리고 곡을 들어보세요. 가락이 더 잘 들리는 정도를 찾아보세요.',
        term: '밀도와 음량',
        theory:
          '같은 시간에 울리는 소리가 많고 촘촘하면 밀도가 높아요. 소리 하나의 크기는 음량이에요. 다른 악기를 덜어 내도 가락이 선명해질 수 있어요.',
        hint: '드럼 음량을 낮춘 안과 하이햇 개수만 줄인 안을 각각 들어보세요.',
        listen: ['촘촘하게', '덜어 내기'],
        challenge: '주인공 악기의 음량을 그대로 두고 더 잘 들리게 해 보세요.',
        stage: 3,
      },
      finish,
    ],
  },
];
const plansForTopic = (topic: Topic) => concepts.find((s) => s.topic === topic)!;
export const concepts = Array.from(
  new Map(foundations.flatMap((p) => p.steps.map((s) => [s.topic, s] as const))).values(),
);
export const soloPlan: Plan = {
  id: 'solo',
  title: '독립 작곡',
  brief: '표현할 장면과 곡 길이, 중심 파트를 정하고 빈 곡을 직접 채워요.',
  bars: '원하는 길이',
  cover: -1,
  focus: '내 의도와 청자의 경험',
  review:
    '다른 장면과 새 소재를 고르세요. 완성한 곡에서 썼던 방법 하나로 원하는 순간을 들려주세요.',
  steps: [
    {
      ...plansForTopic('motif'),
      label: '초안',
      title: '어떤 소리를 기억하게 할까요?',
      task: '내가 정한 장면을 처음부터 끝까지 직접 만들어 보세요.',
    },
    {
      ...plansForTopic('balance'),
      label: '수정',
      title: '초안을 듣고 한 곳을 고르세요',
      task: '초안을 보관한 뒤 원하는 변화가 들리는지 확인하세요. 처음 듣는 사람에게도 물어보세요.',
      stage: 2,
    },
    {
      ...finish,
      task: '초안과 지금 곡을 들어 보세요. 어느 쪽을 남기고 싶은지, 그 이유도 적어 보세요.',
    },
  ],
};
export const plans: Plan[] = [
  ...foundations,
  {
    id: 'window',
    title: '창가 자리',
    brief: '터널을 지나 바다가 보이는 순간을 만들고 처음 가락으로 돌아와요.',
    bars: '32마디',
    cover: 3,
    focus: '주제 · 발전 · 귀환',
    review:
      '첫눈이 내리는 순간을 새 가락으로 표현하세요. 그 순간이 지나간 뒤 처음 가락이 다시 들리게 해 보세요.',
    steps: [
      {
        ...plansForTopic('motif'),
        stage: 2,
        label: '주제',
        title: '다시 알아볼 두 음을 고르세요',
        task: '주제의 시작을 들어 보세요. 두 음이나 리듬을 기억해 두고, 뒤에서 어느 소리를 다시 들려줄지 정하세요.',
        hint: '‘창가 자리’ 5마디의 미–파가 17마디에서 더 높이 들려요. 곡 구성에서 ‘음 바꾸기’를 누르면 이 구간의 사본만 달라져요.',
      },
      {
        ...plansForTopic('answer'),
        stage: 2,
        label: '응답',
        title: '내 가락으로 한 구간을 채워 보세요',
        task: '주제에 대답하는 가락을 직접 만드세요. 어떤 단서를 남길지는 스스로 정해 보세요.',
        hint: '응답의 첫 두 음만 주제에서 가져온 다음 끝을 다른 방향으로 이어 보세요.',
      },
      {
        ...plansForTopic('contrast'),
        stage: 2,
        label: '후렴',
        title: '바다가 언제 보이나요?',
        task: '후렴 첫 마디를 그대로 두고 그 직전까지 드럼이 이어지게 해 보세요. 다른 소리로 후렴의 시작을 또렷하게 만들 수 있나요?',
        hint: '후렴 직전의 마지막 음을 일찍 끝내고 그 자리에 생긴 쉼을 들어 보세요.',
      },
      {
        ...plansForTopic('vary'),
        stage: 2,
        label: '귀환',
        title: '처음의 가락이 어떻게 돌아오나요?',
        task: '마지막 구간에서 주제가 돌아오는 마디를 찾거나 만드세요. 처음과 무엇이 같고 무엇이 달라졌나요?',
        hint: '처음 두 음을 남기고 뒷부분의 음 하나를 생략하거나 길이를 늘려 보세요.',
      },
      {
        ...finish,
        task: '전체를 들으며 다시 확인할 곳을 표시하세요. 장면을 설명하기 전에 다른 사람에게 어느 마디에서 변화가 들렸는지 물어보세요.',
      },
    ],
  },
];
export const planFor = (id: Course) => (id === 'solo' ? soloPlan : plans.find((p) => p.id === id)!);
