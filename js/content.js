// All fixed wording used by the app. PHQ-9 and GAD-7 wording is verbatim (public domain).

export const FREQ_OPTIONS = [
  { value: 0, label: 'Not at all' },
  { value: 1, label: 'Several days' },
  { value: 2, label: 'More than half the days' },
  { value: 3, label: 'Nearly every day' },
];

export const PHQ9 = {
  stem: 'Over the last 2 weeks, how often have you been bothered by any of the following problems?',
  items: [
    'Little interest or pleasure in doing things',
    'Feeling down, depressed, or hopeless',
    'Trouble falling or staying asleep, or sleeping too much',
    'Feeling tired or having little energy',
    'Poor appetite or overeating',
    'Feeling bad about yourself — or that you are a failure or have let yourself or your family down',
    'Trouble concentrating on things, such as reading the newspaper or watching television',
    'Moving or speaking so slowly that other people could have noticed? Or the opposite — being so fidgety or restless that you have been moving around a lot more than usual',
    'Thoughts that you would be better off dead or of hurting yourself in some way',
  ],
};

export const GAD7 = {
  stem: 'Over the last 2 weeks, how often have you been bothered by the following problems?',
  items: [
    'Feeling nervous, anxious, or on edge',
    'Not being able to stop or control worrying',
    'Worrying too much about different things',
    'Trouble relaxing',
    'Being so restless that it is hard to sit still',
    'Becoming easily annoyed or irritable',
    'Feeling afraid, as if something awful might happen',
  ],
};

export const SAFETY_TEXT =
  'You marked thoughts of being better off dead or hurting yourself. Please tell your doctor or therapist. If the thoughts feel strong, call or text 988.';

export const PLEASURE = {
  instruction: 'Think about the past week.',
  scale: [
    { value: 0, label: 'Not at all' },
    { value: 1, label: 'A little' },
    { value: 2, label: 'A fair amount' },
    { value: 3, label: 'Fully, like my old self' },
  ],
  wantPrompt: 'Want: how much I looked forward to it or felt pulled toward it',
  enjoyPrompt: 'Enjoy: how much I enjoyed it when it happened',
  areas: [
    'Time with people I like',
    'Food and drink',
    'Hobbies, games, reading, shows or music',
    'Small sensory things: a hot shower, nice weather, a view, a good smell',
    'Getting something done, or being thanked or praised',
  ],
  initiationsPrompt: 'How many times this week did you start something just because you wanted to?',
};

export const HORMONE = {
  instruction: 'Past week',
  scale: [
    { value: 0, label: 'None' },
    { value: 1, label: 'Mild' },
    { value: 2, label: 'Moderate' },
    { value: 3, label: 'Severe' },
  ],
  items: [
    'Hot flashes or sudden waves of heat',
    'Night sweats',
    'Waking up during the night',
    'Vaginal dryness, or discomfort during sex',
    'Joint or muscle aches',
    'Pounding or racing heartbeat',
    'Sudden mood swings or tearfulness',
    'Feeling cold when others aren’t',
    'Feeling lightheaded when standing up',
    'Thinking about food more than I’d like',
  ],
  groupOf: (i) => (i < 7 ? 'Low-estrogen signs' : 'Low-energy signs'),
  hotFlashNote:
    'Hot flashes or night sweats can point toward menopause rather than hypothalamic amenorrhea. Worth mentioning to your doctor.',
};

export const COPY_PASSAGE =
  'On Tuesday morning, the neighbors gathered near the old library to discuss the flooded parking lot. Several people suggested hiring a contractor, but others worried about the expense. Eventually, they agreed to collect donations and repair the drainage themselves. By Saturday afternoon, everyone had brought shovels, gravel, and sandwiches. The work was exhausting, yet surprisingly cheerful, and when the rain returned the following week, the water finally drained away. Afterward, someone painted a small sign thanking the volunteers, and it still hangs beside the entrance where the children wait for the bus each morning before school begins, rain or shine.';

export const FREE_PROMPT = 'Type for 3 minutes about what you did yesterday. Don’t correct anything.';
export const FREE_SECONDS = 180;
export const FLUENCY_SECONDS = 60;
export const LETTERS = ['F', 'A', 'S'];

export const letterInstruction = (L) =>
  `As many words as you can that start with ${L}. No names, numbers, or the same word with a different ending.`;
export const ANIMAL_INSTRUCTION = 'As many animals as you can.';

export const EVENT_CATEGORIES = [
  { id: 'med', label: 'Medication start / stop / dose change' },
  { id: 'hormone', label: 'Hormone therapy' },
  { id: 'therapy', label: 'Therapy' },
  { id: 'eating', label: 'Eating / exercise change' },
  { id: 'illness', label: 'Illness' },
  { id: 'life', label: 'Life event' },
  { id: 'other', label: 'Other' },
];

export const ERROR_TYPES = {
  missing_function: { label: 'Missing small word', short: 'Missing small', color: 'var(--c1)' },
  missing_content: { label: 'Missing other word', short: 'Missing other', color: 'var(--c2)' },
  ending: { label: 'Ending error', short: 'Ending', color: 'var(--c3)' },
  slip: { label: 'Wrong-key slip', short: 'Key slip', color: 'var(--c4)' },
  misspelling: { label: 'Misspelling', short: 'Misspelling', color: 'var(--c5)' },
  wrong_word: { label: 'Wrong / swapped word', short: 'Wrong word', color: 'var(--c6)' },
  extra: { label: 'Extra word', short: 'Extra', color: 'var(--c7)' },
  none: { label: 'Not an error', short: 'OK', color: 'transparent' },
};

export const COPY_ERROR_ORDER = ['missing_function', 'missing_content', 'ending', 'slip', 'misspelling', 'wrong_word', 'extra'];
export const FREE_TAG_TYPES = ['ending', 'misspelling', 'wrong_word', 'slip'];
export const FREE_ERROR_ORDER = ['missing_function', 'missing_content', 'ending', 'slip', 'misspelling', 'wrong_word'];
