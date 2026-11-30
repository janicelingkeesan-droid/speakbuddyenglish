import {
  DEMO_TEACHER_STUDENTS,
  INITIAL_DEMO_ATTEMPTS,
  INITIAL_VOCABULARY,
} from '../data/demoData';
import {
  BuddyMessage,
  BuddyScenario,
  DifficultyLevel,
  GroupSessionRecord,
  PracticeAttempt,
  StudentRecord,
  StudyBuddy,
  TopicCategory,
  UserSession,
  VocabularyWord,
} from '../types';

const KEYS = {
  SESSION: 'speakbuddy_session_v1',
  ATTEMPTS: 'speakbuddy_attempts_v1',
  VOCABULARY: 'speakbuddy_vocabulary_v1',
  LEADERBOARD_OPT_IN: 'speakbuddy_leaderboard_optin_v1',
  BUDDY_CHATS: 'speakbuddy_buddy_chats_v1',
  STUDY_BUDDIES: 'speakbuddy_buddies_v1',
  GROUP_SESSIONS: 'speakbuddy_group_sessions_v1',
  TEACHER_STUDENTS: 'speakbuddy_teacher_students_v1',
};

const VALID_CATEGORIES: TopicCategory[] = [
  'Education',
  'Technology',
  'Environment',
  'Society',
  'Daily Life',
  'Current Issues',
];

const VALID_DIFFICULTIES: DifficultyLevel[] = [
  'Beginner',
  'Intermediate',
  'Advanced',
];

function safeScore(val: unknown, fallback = 70): number {
  const num = Math.round(Number(val));
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, num));
}

function safeStringList(val: unknown, fallback: string[]): string[] {
  if (!Array.isArray(val)) return fallback;
  const cleaned = val
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function normalizeAttempt(
  raw: unknown,
  fallbackIndex = 1
): PracticeAttempt | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const category = VALID_CATEGORIES.includes(obj.category as TopicCategory)
    ? (obj.category as TopicCategory)
    : 'Education';
  const difficulty = VALID_DIFFICULTIES.includes(obj.difficulty as DifficultyLevel)
    ? (obj.difficulty as DifficultyLevel)
    : 'Intermediate';

  const fluencyScore = safeScore(obj.fluencyScore, 70);
  const pronunciationScore = safeScore(obj.pronunciationScore, 70);
  const grammarScore = safeScore(obj.grammarScore, 70);
  const vocabularyScore = safeScore(obj.vocabularyScore, 70);
  const overallScore = safeScore(
    obj.overallScore,
    Math.round(
      (fluencyScore + pronunciationScore + grammarScore + vocabularyScore) / 4
    )
  );

  const attemptNumRaw = Math.round(Number(obj.attemptNumber));
  const durationRaw = Math.round(Number(obj.durationSeconds));

  return {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id
        : `att-${fallbackIndex}-${Date.now()}`,
    attemptNumber:
      Number.isFinite(attemptNumRaw) && attemptNumRaw > 0
        ? attemptNumRaw
        : fallbackIndex,
    studentId:
      typeof obj.studentId === 'string' && obj.studentId.trim()
        ? obj.studentId
        : 'SB-2048',
    dateISO:
      typeof obj.dateISO === 'string' && !Number.isNaN(Date.parse(obj.dateISO))
        ? obj.dateISO
        : new Date().toISOString(),
    topic:
      typeof obj.topic === 'string' && obj.topic.trim()
        ? obj.topic.trim()
        : 'Speaking Practice Attempt',
    category,
    difficulty,
    durationSeconds:
      Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : 60,
    overallScore,
    fluencyScore,
    pronunciationScore,
    grammarScore,
    vocabularyScore,
    proficiencyLevel:
      typeof obj.proficiencyLevel === 'string' && obj.proficiencyLevel.trim()
        ? obj.proficiencyLevel
        : 'CEFR B2 · MUET Band 4',
    transcript:
      typeof obj.transcript === 'string' && obj.transcript.trim()
        ? obj.transcript
        : 'Spoken response recorded.',
    summary:
      typeof obj.summary === 'string' && obj.summary.trim()
        ? obj.summary
        : 'Practice attempt saved.',
    strengths: safeStringList(obj.strengths, [
      'Clear effort addressing the topic prompt.',
    ]),
    areasForImprovement: safeStringList(obj.areasForImprovement, [
      'Continue expanding supporting examples.',
    ]),
    actionableTips: safeStringList(obj.actionableTips, [
      'Use transition phrases to connect your main ideas.',
    ]),
    isDemo: Boolean(obj.isDemo),
    source:
      obj.source === 'gemini' || obj.source === 'fallback' || obj.source === 'demo'
        ? obj.source
        : obj.isDemo
          ? 'demo'
          : undefined,
  };
}

export function normalizeVocabularyWord(
  raw: unknown,
  fallbackIndex = 1
): VocabularyWord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.word !== 'string' || !obj.word.trim()) return null;

  return {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id
        : `voc-${fallbackIndex}-${Date.now()}`,
    word: obj.word.trim(),
    pronunciation:
      typeof obj.pronunciation === 'string' && obj.pronunciation.trim()
        ? obj.pronunciation.trim()
        : '/—/',
    definition:
      typeof obj.definition === 'string' && obj.definition.trim()
        ? obj.definition.trim()
        : 'Saved vocabulary item.',
    example:
      typeof obj.example === 'string' && obj.example.trim()
        ? obj.example.trim()
        : `I practiced using "${obj.word.trim()}" in conversation.`,
    category:
      typeof obj.category === 'string' && obj.category.trim()
        ? obj.category.trim()
        : 'General',
    addedAtISO:
      typeof obj.addedAtISO === 'string' && !Number.isNaN(Date.parse(obj.addedAtISO))
        ? obj.addedAtISO
        : new Date().toISOString(),
    isDemo: Boolean(obj.isDemo),
  };
}

export function loadSession(): UserSession | null {
  try {
    const raw = localStorage.getItem(KEYS.SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserSession>;
    if (!parsed || typeof parsed !== 'object' || !parsed.id || !parsed.role) {
      return null;
    }
    return {
      id: String(parsed.id),
      uid: typeof parsed.uid === 'string' ? parsed.uid : undefined,
      name: String(parsed.name || 'Learner'),
      email: String(parsed.email || 'learner@speakbuddy.edu'),
      role: parsed.role === 'teacher' ? 'teacher' : 'student',
      isDemo: Boolean(parsed.isDemo),
      authProvider:
        parsed.authProvider === 'firebase' ||
        parsed.authProvider === 'demo' ||
        parsed.authProvider === 'guest'
          ? parsed.authProvider
          : parsed.isDemo
            ? 'demo'
            : undefined,
    };
  } catch {
    return null;
  }
}

export function saveSession(session: UserSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(KEYS.SESSION);
    } else {
      localStorage.setItem(KEYS.SESSION, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAttempts(): PracticeAttempt[] {
  try {
    const raw = localStorage.getItem(KEYS.ATTEMPTS);
    if (!raw) {
      localStorage.setItem(KEYS.ATTEMPTS, JSON.stringify(INITIAL_DEMO_ATTEMPTS));
      return INITIAL_DEMO_ATTEMPTS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      localStorage.setItem(KEYS.ATTEMPTS, JSON.stringify(INITIAL_DEMO_ATTEMPTS));
      return INITIAL_DEMO_ATTEMPTS;
    }
    const normalized = parsed
      .map((item, idx) => normalizeAttempt(item, idx + 1))
      .filter((item): item is PracticeAttempt => item !== null);
    if (normalized.length === 0) {
      localStorage.setItem(KEYS.ATTEMPTS, JSON.stringify(INITIAL_DEMO_ATTEMPTS));
      return INITIAL_DEMO_ATTEMPTS;
    }
    return normalized;
  } catch {
    return INITIAL_DEMO_ATTEMPTS;
  }
}

export function saveAttempts(attempts: PracticeAttempt[]): void {
  try {
    const normalized = (Array.isArray(attempts) ? attempts : [])
      .map((item, idx) => normalizeAttempt(item, idx + 1))
      .filter((item): item is PracticeAttempt => item !== null);
    localStorage.setItem(KEYS.ATTEMPTS, JSON.stringify(normalized));
  } catch {
    // Ignore
  }
}

export function loadVocabulary(): VocabularyWord[] {
  try {
    const raw = localStorage.getItem(KEYS.VOCABULARY);
    if (!raw) {
      localStorage.setItem(KEYS.VOCABULARY, JSON.stringify(INITIAL_VOCABULARY));
      return INITIAL_VOCABULARY;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return INITIAL_VOCABULARY;
    return parsed
      .map((item, idx) => normalizeVocabularyWord(item, idx + 1))
      .filter((item): item is VocabularyWord => item !== null);
  } catch {
    return INITIAL_VOCABULARY;
  }
}

export function saveVocabulary(words: VocabularyWord[]): void {
  try {
    const normalized = (Array.isArray(words) ? words : [])
      .map((item, idx) => normalizeVocabularyWord(item, idx + 1))
      .filter((item): item is VocabularyWord => item !== null);
    localStorage.setItem(KEYS.VOCABULARY, JSON.stringify(normalized));
  } catch {
    // Ignore
  }
}

export function loadLeaderboardOptIn(): boolean {
  try {
    const raw = localStorage.getItem(KEYS.LEADERBOARD_OPT_IN);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveLeaderboardOptIn(optIn: boolean): void {
  try {
    localStorage.setItem(KEYS.LEADERBOARD_OPT_IN, String(optIn));
  } catch {
    // Ignore
  }
}

const DEFAULT_BUDDY_CHATS: Record<BuddyScenario, BuddyMessage[]> = {
  'Everyday Campus Life': [],
  'MUET-Style Discussion': [],
  'Casual Small Talk': [],
};

export function loadBuddyChats(
  scopeKey = 'demo'
): Record<BuddyScenario, BuddyMessage[]> {
  try {
    const raw = localStorage.getItem(`${KEYS.BUDDY_CHATS}_${scopeKey}`);
    if (!raw) return { ...DEFAULT_BUDDY_CHATS };
    const parsed = JSON.parse(raw) as Partial<Record<BuddyScenario, BuddyMessage[]>>;
    return {
      'Everyday Campus Life': Array.isArray(parsed['Everyday Campus Life'])
        ? parsed['Everyday Campus Life']
        : [],
      'MUET-Style Discussion': Array.isArray(parsed['MUET-Style Discussion'])
        ? parsed['MUET-Style Discussion']
        : [],
      'Casual Small Talk': Array.isArray(parsed['Casual Small Talk'])
        ? parsed['Casual Small Talk']
        : [],
    };
  } catch {
    return { ...DEFAULT_BUDDY_CHATS };
  }
}

export function saveBuddyChats(
  chats: Record<BuddyScenario, BuddyMessage[]>,
  scopeKey = 'demo'
): void {
  try {
    localStorage.setItem(`${KEYS.BUDDY_CHATS}_${scopeKey}`, JSON.stringify(chats));
  } catch {
    // Ignore
  }
}

export function normalizeStudyBuddy(raw: unknown): StudyBuddy | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : '';
  if (!id || !name) return null;

  const status =
    obj.status === 'online' || obj.status === 'ready' || obj.status === 'offline'
      ? obj.status
      : 'ready';

  return {
    id,
    name,
    email: typeof obj.email === 'string' && obj.email.trim() ? obj.email.trim() : undefined,
    status,
    proficiencyLevel:
      typeof obj.proficiencyLevel === 'string' && obj.proficiencyLevel.trim()
        ? obj.proficiencyLevel.trim()
        : 'CEFR B2 · MUET Band 4',
    specialty:
      typeof obj.specialty === 'string' && obj.specialty.trim()
        ? obj.specialty.trim()
        : 'Collaborative peer discussion',
    addedAtISO:
      typeof obj.addedAtISO === 'string' && !Number.isNaN(Date.parse(obj.addedAtISO))
        ? obj.addedAtISO
        : new Date().toISOString(),
  };
}

export function loadStudyBuddies(): StudyBuddy[] {
  try {
    const raw = localStorage.getItem(KEYS.STUDY_BUDDIES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeStudyBuddy(item))
      .filter((item): item is StudyBuddy => item !== null);
  } catch {
    return [];
  }
}

export function saveStudyBuddies(buddies: StudyBuddy[]): void {
  try {
    const normalized = (Array.isArray(buddies) ? buddies : [])
      .map((item) => normalizeStudyBuddy(item))
      .filter((item): item is StudyBuddy => item !== null);
    localStorage.setItem(KEYS.STUDY_BUDDIES, JSON.stringify(normalized));
  } catch {
    // Ignore
  }
}

export function loadGroupSessions(): GroupSessionRecord[] {
  try {
    const raw = localStorage.getItem(KEYS.GROUP_SESSIONS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is GroupSessionRecord =>
        Boolean(item && typeof item === 'object' && typeof item.id === 'string' && item.assessment)
    );
  } catch {
    return [];
  }
}

export function saveGroupSessions(sessions: GroupSessionRecord[]): void {
  try {
    const list = Array.isArray(sessions) ? sessions : [];
    localStorage.setItem(KEYS.GROUP_SESSIONS, JSON.stringify(list));
  } catch {
    // Ignore
  }
}

export function normalizeStudentRecord(raw: unknown): StudentRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const studentId =
    typeof obj.studentId === 'string' && obj.studentId.trim()
      ? obj.studentId.trim()
      : '';
  if (!studentId) return null;

  const recentTopics = Array.isArray(obj.recentTopics)
    ? obj.recentTopics
        .filter((rt): rt is Record<string, unknown> => Boolean(rt && typeof rt === 'object'))
        .map((rt) => ({
          id: typeof rt.id === 'string' ? rt.id : undefined,
          dateISO:
            typeof rt.dateISO === 'string' && !Number.isNaN(Date.parse(rt.dateISO))
              ? rt.dateISO
              : new Date().toISOString(),
          topic:
            typeof rt.topic === 'string' && rt.topic.trim()
              ? rt.topic.trim()
              : 'Speaking Practice',
          category: VALID_CATEGORIES.includes(rt.category as TopicCategory)
            ? (rt.category as TopicCategory)
            : 'Education',
          difficulty: VALID_DIFFICULTIES.includes(rt.difficulty as DifficultyLevel)
            ? (rt.difficulty as DifficultyLevel)
            : 'Intermediate',
          score: safeScore(rt.score, 70),
          fluencyScore:
            rt.fluencyScore !== undefined ? safeScore(rt.fluencyScore, 70) : undefined,
          pronunciationScore:
            rt.pronunciationScore !== undefined
              ? safeScore(rt.pronunciationScore, 70)
              : undefined,
          grammarScore:
            rt.grammarScore !== undefined ? safeScore(rt.grammarScore, 70) : undefined,
          vocabularyScore:
            rt.vocabularyScore !== undefined
              ? safeScore(rt.vocabularyScore, 70)
              : undefined,
          durationSeconds:
            typeof rt.durationSeconds === 'number' && rt.durationSeconds > 0
              ? Math.round(rt.durationSeconds)
              : undefined,
          summary:
            typeof rt.summary === 'string' && rt.summary.trim()
              ? rt.summary.trim()
              : 'Completed speaking attempt.',
        }))
    : [];

  const totalAttemptsRaw = Math.max(0, Math.round(Number(obj.totalAttempts) || 0));

  return {
    studentId,
    displayName:
      typeof obj.displayName === 'string' && obj.displayName.trim()
        ? obj.displayName.trim()
        : undefined,
    cohort:
      typeof obj.cohort === 'string' && obj.cohort.trim()
        ? obj.cohort.trim()
        : 'Cohort A · Morning',
    status: obj.status === 'Inactive' ? 'Inactive' : 'Active',
    totalAttempts: totalAttemptsRaw,
    averageScore: totalAttemptsRaw === 0 ? 0 : safeScore(obj.averageScore, 0),
    fluencyAvg: totalAttemptsRaw === 0 ? 0 : safeScore(obj.fluencyAvg, 0),
    pronunciationAvg: totalAttemptsRaw === 0 ? 0 : safeScore(obj.pronunciationAvg, 0),
    grammarAvg: totalAttemptsRaw === 0 ? 0 : safeScore(obj.grammarAvg, 0),
    vocabularyAvg: totalAttemptsRaw === 0 ? 0 : safeScore(obj.vocabularyAvg, 0),
    proficiencyLevel:
      typeof obj.proficiencyLevel === 'string' && obj.proficiencyLevel.trim()
        ? obj.proficiencyLevel.trim()
        : totalAttemptsRaw === 0
          ? 'Not assessed yet'
          : 'CEFR B2 · MUET Band 4',
    streakDays: Math.max(0, Math.round(Number(obj.streakDays) || 0)),
    lastActiveISO:
      typeof obj.lastActiveISO === 'string' && !Number.isNaN(Date.parse(obj.lastActiveISO))
        ? obj.lastActiveISO
        : new Date().toISOString(),
    recentTopics,
  };
}

export function loadTeacherStudents(): StudentRecord[] {
  try {
    const raw = localStorage.getItem(KEYS.TEACHER_STUDENTS);
    if (!raw) {
      localStorage.setItem(KEYS.TEACHER_STUDENTS, JSON.stringify(DEMO_TEACHER_STUDENTS));
      return DEMO_TEACHER_STUDENTS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      localStorage.setItem(KEYS.TEACHER_STUDENTS, JSON.stringify(DEMO_TEACHER_STUDENTS));
      return DEMO_TEACHER_STUDENTS;
    }
    const normalized = parsed
      .map((item) => normalizeStudentRecord(item))
      .filter((item): item is StudentRecord => item !== null);
    return normalized.length > 0 ? normalized : DEMO_TEACHER_STUDENTS;
  } catch {
    return DEMO_TEACHER_STUDENTS;
  }
}

export function saveTeacherStudents(students: StudentRecord[]): void {
  try {
    const normalized = (Array.isArray(students) ? students : [])
      .map((item) => normalizeStudentRecord(item))
      .filter((item): item is StudentRecord => item !== null);
    localStorage.setItem(KEYS.TEACHER_STUDENTS, JSON.stringify(normalized));
  } catch {
    // Ignore
  }
}

export function resetDemoData(): {
  attempts: PracticeAttempt[];
  vocabulary: VocabularyWord[];
  buddies: StudyBuddy[];
  groupSessions: GroupSessionRecord[];
  teacherStudents: StudentRecord[];
} {
  saveAttempts(INITIAL_DEMO_ATTEMPTS);
  saveVocabulary(INITIAL_VOCABULARY);
  saveLeaderboardOptIn(true);
  saveStudyBuddies([]);
  saveGroupSessions([]);
  saveTeacherStudents(DEMO_TEACHER_STUDENTS);
  return {
    attempts: INITIAL_DEMO_ATTEMPTS,
    vocabulary: INITIAL_VOCABULARY,
    buddies: [],
    groupSessions: [],
    teacherStudents: DEMO_TEACHER_STUDENTS,
  };
}

export function getKuchingDateKey(iso?: string): string {
  try {
    const date = iso ? new Date(iso) : new Date();
    const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kuching',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(safeDate);
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function getKuchingDateKeyFromMs(ms: number): string {
  try {
    const safeDate = Number.isFinite(ms) ? new Date(ms) : new Date();
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kuching',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(safeDate);
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map((n) => Number(n));
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export function computeStreaksFromDateKeys(
  rawDateKeys: string[],
  referenceTodayKey?: string
): {
  currentStreak: number;
  longestStreak: number;
  totalActiveDays: number;
  lastPracticeDateKuching: string | null;
} {
  if (!Array.isArray(rawDateKeys) || rawDateKeys.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      totalActiveDays: 0,
      lastPracticeDateKuching: null,
    };
  }

  const uniqueDays = Array.from(
    new Set(rawDateKeys.filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)))
  ).sort();

  if (uniqueDays.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      totalActiveDays: 0,
      lastPracticeDateKuching: null,
    };
  }

  let longestStreak = 1;
  let running = 1;
  for (let i = 1; i < uniqueDays.length; i += 1) {
    if (shiftDateKey(uniqueDays[i - 1], 1) === uniqueDays[i]) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else {
      running = 1;
    }
  }

  const todayKey =
    referenceTodayKey && /^\d{4}-\d{2}-\d{2}$/.test(referenceTodayKey)
      ? referenceTodayKey
      : getKuchingDateKey();
  const yesterdayKey = shiftDateKey(todayKey, -1);
  const daySet = new Set(uniqueDays);
  const lastDay = uniqueDays[uniqueDays.length - 1];

  let currentStreak = 0;
  let cursor = daySet.has(todayKey)
    ? todayKey
    : daySet.has(yesterdayKey)
      ? yesterdayKey
      : '';

  while (cursor && daySet.has(cursor)) {
    currentStreak += 1;
    cursor = shiftDateKey(cursor, -1);
  }

  return {
    currentStreak,
    longestStreak,
    totalActiveDays: uniqueDays.length,
    lastPracticeDateKuching: lastDay,
  };
}

export function computeRealStreaks(
  dateIsos: string[],
  referenceTodayKey?: string
): {
  currentStreak: number;
  longestStreak: number;
  totalActiveDays: number;
  lastPracticeDateKuching: string | null;
} {
  if (!Array.isArray(dateIsos) || dateIsos.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      totalActiveDays: 0,
      lastPracticeDateKuching: null,
    };
  }
  const dateKeys = dateIsos.map((iso) => getKuchingDateKey(iso));
  return computeStreaksFromDateKeys(dateKeys, referenceTodayKey);
}

export function mapOverallScoreToProficiency(overallScore: number): string {
  if (overallScore < 45) return 'CEFR A2 · MUET Band 2';
  if (overallScore < 58) return 'CEFR B1 · MUET Band 3';
  if (overallScore < 68) return 'CEFR B1+ · MUET Band 3.5';
  if (overallScore < 76) return 'CEFR B2 · MUET Band 4';
  if (overallScore < 85) return 'CEFR B2+ · MUET Band 4.5';
  if (overallScore < 92) return 'CEFR C1 · MUET Band 5';
  return 'CEFR C2 · MUET Band 6';
}

export interface ActivityDaySummary {
  dateKey: string;
  individualCount: number;
  groupCount: number;
  totalCount: number;
}

export function buildActivityDayMap(params: {
  dailyActivities?: Array<{
    dateKey: string;
    individualCount: number;
    groupCount: number;
  }>;
  attempts?: PracticeAttempt[];
  groupAttemptDates?: string[];
}): Record<string, ActivityDaySummary> {
  const map: Record<string, ActivityDaySummary> = {};

  for (const act of params.dailyActivities ?? []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(act.dateKey)) continue;
    const ind = Math.max(0, Math.round(act.individualCount || 0));
    const grp = Math.max(0, Math.round(act.groupCount || 0));
    if (ind + grp <= 0) continue;
    map[act.dateKey] = {
      dateKey: act.dateKey,
      individualCount: ind,
      groupCount: grp,
      totalCount: ind + grp,
    };
  }

  // Merge any individual/group attempts whose dateKey isn't yet reflected in dailyActivity docs
  const attemptCountsByDay: Record<string, { ind: number; grp: number }> = {};
  for (const att of params.attempts ?? []) {
    const dk = getKuchingDateKey(att.dateISO);
    if (!attemptCountsByDay[dk]) attemptCountsByDay[dk] = { ind: 0, grp: 0 };
    attemptCountsByDay[dk].ind += 1;
  }
  for (const iso of params.groupAttemptDates ?? []) {
    const dk = getKuchingDateKey(iso);
    if (!attemptCountsByDay[dk]) attemptCountsByDay[dk] = { ind: 0, grp: 0 };
    attemptCountsByDay[dk].grp += 1;
  }

  for (const [dk, counts] of Object.entries(attemptCountsByDay)) {
    const existing = map[dk];
    const ind = Math.max(existing?.individualCount ?? 0, counts.ind);
    const grp = Math.max(existing?.groupCount ?? 0, counts.grp);
    if (ind + grp > 0) {
      map[dk] = {
        dateKey: dk,
        individualCount: ind,
        groupCount: grp,
        totalCount: ind + grp,
      };
    }
  }

  return map;
}

export function computeStudentStats(attempts: PracticeAttempt[]) {
  const safeList = Array.isArray(attempts) ? attempts : [];
  if (safeList.length === 0) {
    return {
      averageScore: 0,
      latestScore: 0,
      personalBest: 0,
      totalAttempts: 0,
      currentLevel: 'Not enough assessment data yet.',
      streakDays: 0,
      longestStreak: 0,
      skills: { fluency: 0, pronunciation: 0, grammar: 0, vocabulary: 0 },
      skillDeltas: { fluency: 0, pronunciation: 0, grammar: 0, vocabulary: 0 },
    };
  }

  const totalAttempts = safeList.length;
  const avg = (fn: (a: PracticeAttempt) => number) =>
    Math.round(
      safeList.reduce((acc, item) => acc + safeScore(fn(item), 0), 0) / totalAttempts
    );

  const averageScore = avg((a) => a.overallScore);
  const personalBest = Math.max(
    ...safeList.map((a) => safeScore(a.overallScore, 0))
  );

  const latest = safeList[safeList.length - 1];
  const first = safeList[0];

  const hasDemoEntries = safeList.some((a) => a.isDemo);
  const nonDemoCount = safeList.filter((a) => !a.isDemo).length;
  const realStreaks = computeRealStreaks(safeList.map((a) => a.dateISO));
  const streakDays = hasDemoEntries
    ? nonDemoCount > 0
      ? Math.max(5, 5 + Math.min(nonDemoCount, 7))
      : 5
    : realStreaks.currentStreak;
  const longestStreak = hasDemoEntries
    ? Math.max(streakDays, realStreaks.longestStreak)
    : realStreaks.longestStreak;

  return {
    averageScore,
    latestScore: safeScore(latest.overallScore, 0),
    personalBest,
    totalAttempts,
    currentLevel:
      latest.proficiencyLevel || mapOverallScoreToProficiency(averageScore),
    streakDays,
    longestStreak,
    skills: {
      fluency: avg((a) => a.fluencyScore),
      pronunciation: avg((a) => a.pronunciationScore),
      grammar: avg((a) => a.grammarScore),
      vocabulary: avg((a) => a.vocabularyScore),
    },
    skillDeltas: {
      fluency: safeScore(latest.fluencyScore, 0) - safeScore(first.fluencyScore, 0),
      pronunciation:
        safeScore(latest.pronunciationScore, 0) - safeScore(first.pronunciationScore, 0),
      grammar: safeScore(latest.grammarScore, 0) - safeScore(first.grammarScore, 0),
      vocabulary:
        safeScore(latest.vocabularyScore, 0) - safeScore(first.vocabularyScore, 0),
    },
  };
}

export function formatShortDate(iso: string): string {
  try {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return 'Recent';
    return parsed.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return 'Recent';
  }
}

export function formatDuration(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
