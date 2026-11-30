import { PracticeAttempt, VocabularyWord } from '../types';
import { normalizeAttempt, normalizeVocabularyWord } from './storage';
import { saveUserIndividualAttempt, saveUserVocabularyWord } from '../services/profileService';
import { computeRealStreaks, computeStudentStats } from './storage';

export interface LegacyLocalInspection {
  hasNonDemoAttempts: boolean;
  nonDemoAttempts: PracticeAttempt[];
  hasNonDemoVocabulary: boolean;
  nonDemoVocabulary: VocabularyWord[];
  demoItemCount: number;
  legacyBuddyCount: number;
  legacyGroupSessionCount: number;
}

const LEGACY_KEYS = {
  ATTEMPTS: 'speakbuddy_attempts_v1',
  VOCABULARY: 'speakbuddy_vocabulary_v1',
  BUDDIES: 'speakbuddy_buddies_v1',
  GROUP_SESSIONS: 'speakbuddy_group_sessions_v1',
};

/**
 * Inspects legacy browser localStorage safely without modifying or deleting data,
 * separating demo records (isDemo: true) from any genuine non-demo records.
 */
export function inspectLegacyLocalData(): LegacyLocalInspection {
  let nonDemoAttempts: PracticeAttempt[] = [];
  let nonDemoVocabulary: VocabularyWord[] = [];
  let demoItemCount = 0;
  let legacyBuddyCount = 0;
  let legacyGroupSessionCount = 0;

  try {
    const rawAttempts = localStorage.getItem(LEGACY_KEYS.ATTEMPTS);
    if (rawAttempts) {
      const parsed = JSON.parse(rawAttempts);
      if (Array.isArray(parsed)) {
        for (let i = 0; i < parsed.length; i += 1) {
          const item = normalizeAttempt(parsed[i], i + 1);
          if (!item) continue;
          if (item.isDemo) {
            demoItemCount += 1;
          } else {
            nonDemoAttempts.push(item);
          }
        }
      }
    }
  } catch {
    nonDemoAttempts = [];
  }

  try {
    const rawVocab = localStorage.getItem(LEGACY_KEYS.VOCABULARY);
    if (rawVocab) {
      const parsed = JSON.parse(rawVocab);
      if (Array.isArray(parsed)) {
        for (let i = 0; i < parsed.length; i += 1) {
          const word = normalizeVocabularyWord(parsed[i], i + 1);
          if (!word) continue;
          if (word.isDemo) {
            demoItemCount += 1;
          } else {
            nonDemoVocabulary.push(word);
          }
        }
      }
    }
  } catch {
    nonDemoVocabulary = [];
  }

  try {
    const rawBuddies = localStorage.getItem(LEGACY_KEYS.BUDDIES);
    if (rawBuddies) {
      const parsed = JSON.parse(rawBuddies);
      if (Array.isArray(parsed)) legacyBuddyCount = parsed.length;
    }
  } catch {
    legacyBuddyCount = 0;
  }

  try {
    const rawGroups = localStorage.getItem(LEGACY_KEYS.GROUP_SESSIONS);
    if (rawGroups) {
      const parsed = JSON.parse(rawGroups);
      if (Array.isArray(parsed)) legacyGroupSessionCount = parsed.length;
    }
  } catch {
    legacyGroupSessionCount = 0;
  }

  return {
    hasNonDemoAttempts: nonDemoAttempts.length > 0,
    nonDemoAttempts,
    hasNonDemoVocabulary: nonDemoVocabulary.length > 0,
    nonDemoVocabulary,
    demoItemCount,
    legacyBuddyCount,
    legacyGroupSessionCount,
  };
}

/**
 * Explicitly migrates genuine non-demo local attempts/vocabulary into the authenticated
 * Firebase user's account without ever importing Demo items (isDemo: true).
 */
export async function migrateNonDemoLocalDataToFirebase(params: {
  uid: string;
  studentId: string;
  existingAttempts: PracticeAttempt[];
  existingVocabulary: VocabularyWord[];
  totalGroupSessions: number;
}): Promise<{ migratedAttempts: number; migratedWords: number }> {
  const inspection = inspectLegacyLocalData();
  const existingAttemptIds = new Set(params.existingAttempts.map((a) => a.id));
  const existingWords = new Set(
    params.existingVocabulary.map((w) => w.word.trim().toLowerCase())
  );

  let migratedAttempts = 0;
  let runningAttempts = [...params.existingAttempts];

  for (const att of inspection.nonDemoAttempts) {
    if (att.isDemo || existingAttemptIds.has(att.id)) continue;
    const nextAttempt: PracticeAttempt = {
      ...att,
      studentId: params.studentId,
      attemptNumber: runningAttempts.length + 1,
      isDemo: false,
    };
    runningAttempts = [...runningAttempts, nextAttempt];
    const stats = computeStudentStats(runningAttempts);
    const streaks = computeRealStreaks(runningAttempts.map((a) => a.dateISO));
    await saveUserIndividualAttempt({
      uid: params.uid,
      studentId: params.studentId,
      attempt: nextAttempt,
      updatedStats: {
        totalIndividualAttempts: runningAttempts.length,
        totalGroupSessions: params.totalGroupSessions,
        averageScore: stats.averageScore,
        currentStreak: streaks.currentStreak,
        longestStreak: streaks.longestStreak,
        proficiencyLevel: stats.currentLevel,
        lastPracticeDateKuching: streaks.lastPracticeDateKuching,
      },
    });
    migratedAttempts += 1;
  }

  let migratedWords = 0;
  for (const word of inspection.nonDemoVocabulary) {
    if (word.isDemo || existingWords.has(word.word.trim().toLowerCase())) continue;
    await saveUserVocabularyWord(params.uid, { ...word, isDemo: false });
    existingWords.add(word.word.trim().toLowerCase());
    migratedWords += 1;
  }

  return { migratedAttempts, migratedWords };
}
