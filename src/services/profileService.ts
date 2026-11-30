import { updateProfile, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AvailabilityStatus,
  AvatarId,
  DailyActivityRecord,
  PracticeAttempt,
  StudentPrivateProfile,
  StudentPrivateStats,
  StudentPublicProfile,
  UserRole,
  VocabularyWord,
} from '../types';
import {
  getKuchingDateKey,
  normalizeAttempt,
  normalizeVocabularyWord,
} from '../utils/storage';

const STUDENT_ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

const VALID_AVATAR_IDS: AvatarId[] = [
  'navy-owl',
  'mint-wave',
  'sky-spark',
  'amber-sun',
  'indigo-book',
  'emerald-leaf',
];

const VALID_AVAILABILITY: AvailabilityStatus[] = ['online', 'practicing', 'away'];

export function sanitizeAvatarId(val: unknown): AvatarId {
  return VALID_AVATAR_IDS.includes(val as AvatarId)
    ? (val as AvatarId)
    : 'navy-owl';
}

export function sanitizeAvailability(val: unknown): AvailabilityStatus {
  return VALID_AVAILABILITY.includes(val as AvailabilityStatus)
    ? (val as AvailabilityStatus)
    : 'online';
}

export function deriveDisplayNameFromUser(
  user: User,
  preferredName?: string
): string {
  const candidate = (preferredName ?? user.displayName ?? '').trim();
  if (candidate) return candidate.slice(0, 80);
  const emailPrefix = user.email?.split('@')[0] ?? 'Learner';
  const formatted = emailPrefix
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
  return (formatted || 'SpeakBuddy Student').slice(0, 80);
}

function fnv1a32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Generates deterministic Student ID candidates from the full Firebase UID
 * using two independent 32-bit FNV-1a passes mapped onto an unambiguous 32-char alphabet.
 */
export function deriveStudentIdCandidates(uid: string): string[] {
  const baseCode = (salt: string): string => {
    const h1 = fnv1a32(`${uid}:${salt}:a`, 0x811c9dc5);
    const h2 = fnv1a32(`${uid}:${salt}:b`, 0x9e3779b9);
    const chars = [
      STUDENT_ID_ALPHABET[h1 & 31],
      STUDENT_ID_ALPHABET[(h1 >>> 5) & 31],
      STUDENT_ID_ALPHABET[(h1 >>> 10) & 31],
      STUDENT_ID_ALPHABET[h2 & 31],
      STUDENT_ID_ALPHABET[(h2 >>> 5) & 31],
      STUDENT_ID_ALPHABET[(h2 >>> 10) & 31],
    ];
    return `SB-${chars.join('')}`;
  };

  const primary = baseCode('primary');
  const candidates = [primary];
  for (let i = 2; i <= 9; i += 1) {
    candidates.push(`${primary}${i}`);
  }
  candidates.push(baseCode('alt-1'));
  candidates.push(baseCode('alt-2'));
  return candidates;
}

export function createEmptyStudentStats(): StudentPrivateStats {
  return {
    totalIndividualAttempts: 0,
    totalGroupSessions: 0,
    averageScore: 0,
    currentStreak: 0,
    longestStreak: 0,
    proficiencyLevel: 'Not enough assessment data yet.',
    lastPracticeDateKuching: null,
  };
}

function timestampToISO(val: unknown): string | undefined {
  if (!val) return undefined;
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as { toDate?: unknown }).toDate === 'function'
  ) {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return undefined;
    }
  }
  if (typeof val === 'string' && !Number.isNaN(Date.parse(val))) {
    return val;
  }
  return undefined;
}

export interface EnsureStudentProfileResult {
  publicProfile: StudentPublicProfile;
  privateProfile: StudentPrivateProfile;
  role: UserRole;
}

/**
 * Ensures the authenticated user has permanent, split public/private profile documents
 * and an atomic Student ID reservation in `studentIds/{studentId}`.
 */
export async function ensureStudentProfile(
  user: User,
  preferredDisplayName?: string
): Promise<EnsureStudentProfileResult> {
  const uid = user.uid;
  const userDocRef = doc(db, 'users', uid);
  const privateDocRef = doc(db, 'users', uid, 'private', 'info');
  const teacherDocRef = doc(db, 'teachers', uid);

  let isTrustedTeacher = false;
  try {
    const teacherSnap = await getDoc(teacherDocRef);
    if (teacherSnap.exists() && teacherSnap.data()?.active !== false) {
      isTrustedTeacher = true;
    }
  } catch {
    // Absence or permission denial on teachers collection keeps student role safely
  }

  const displayName = deriveDisplayNameFromUser(user, preferredDisplayName);
  const email = (user.email ?? '').trim().slice(0, 160);
  const idCandidates = deriveStudentIdCandidates(uid);

  try {
    const result = await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userDocRef);
      const privateSnap = await tx.get(privateDocRef);

      if (userSnap.exists()) {
        const data = userSnap.data() as Record<string, unknown>;
        const existingStudentId =
          typeof data.studentId === 'string' && data.studentId.trim()
            ? data.studentId.trim()
            : idCandidates[0];
        const existingRole: UserRole =
          isTrustedTeacher || data.role === 'teacher' ? 'teacher' : 'student';
        const existingName =
          typeof data.displayName === 'string' && data.displayName.trim()
            ? data.displayName.trim()
            : displayName;
        const existingAvatar = sanitizeAvatarId(data.avatarId);
        const existingAvailability = sanitizeAvailability(data.availability);

        // Ensure studentIds reservation doc exists for legacy profiles
        const sidRef = doc(db, 'studentIds', existingStudentId);
        const sidSnap = await tx.get(sidRef);
        if (!sidSnap.exists()) {
          tx.set(sidRef, {
            studentId: existingStudentId,
            uid,
            displayName: existingName,
            avatarId: existingAvatar,
            availability: existingAvailability,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        let resolvedStats = createEmptyStudentStats();
        let privateCreatedISO = timestampToISO(data.createdAt);
        let privateUpdatedISO = timestampToISO(data.updatedAt);

        if (privateSnap.exists()) {
          const pData = privateSnap.data() as Record<string, unknown>;
          const rawStats = (pData.stats ?? {}) as Record<string, unknown>;
          resolvedStats = {
            totalIndividualAttempts: Math.max(
              0,
              Math.round(Number(rawStats.totalIndividualAttempts) || 0)
            ),
            totalGroupSessions: Math.max(
              0,
              Math.round(Number(rawStats.totalGroupSessions) || 0)
            ),
            averageScore: Math.max(
              0,
              Math.min(100, Math.round(Number(rawStats.averageScore) || 0))
            ),
            currentStreak: Math.max(
              0,
              Math.round(Number(rawStats.currentStreak) || 0)
            ),
            longestStreak: Math.max(
              0,
              Math.round(Number(rawStats.longestStreak) || 0)
            ),
            proficiencyLevel:
              typeof rawStats.proficiencyLevel === 'string' &&
              rawStats.proficiencyLevel.trim() &&
              rawStats.proficiencyLevel.trim() !== 'Not assessed yet'
                ? rawStats.proficiencyLevel.trim()
                : 'Not enough assessment data yet.',
            lastPracticeDateKuching:
              typeof rawStats.lastPracticeDateKuching === 'string'
                ? rawStats.lastPracticeDateKuching
                : null,
          };
          privateCreatedISO = timestampToISO(pData.createdAt) ?? privateCreatedISO;
          privateUpdatedISO = timestampToISO(pData.updatedAt) ?? privateUpdatedISO;
        } else {
          tx.set(privateDocRef, {
            uid,
            studentId: existingStudentId,
            email,
            role: existingRole,
            stats: resolvedStats,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const publicProfile: StudentPublicProfile = {
          uid,
          studentId: existingStudentId,
          displayName: existingName,
          avatarId: existingAvatar,
          availability: existingAvailability,
          role: existingRole,
          createdAtISO: timestampToISO(data.createdAt),
          updatedAtISO: timestampToISO(data.updatedAt),
        };

        const privateProfile: StudentPrivateProfile = {
          uid,
          studentId: existingStudentId,
          email,
          role: existingRole,
          stats: resolvedStats,
          createdAtISO: privateCreatedISO,
          updatedAtISO: privateUpdatedISO,
        };

        return { publicProfile, privateProfile, role: existingRole };
      }

      // New user: find first unclaimed deterministic Student ID inside the transaction
      let chosenStudentId = idCandidates[0];
      let foundUnclaimed = false;

      for (const candidate of idCandidates) {
        const sidRef = doc(db, 'studentIds', candidate);
        const sidSnap = await tx.get(sidRef);
        if (!sidSnap.exists() || sidSnap.data()?.uid === uid) {
          chosenStudentId = candidate;
          foundUnclaimed = true;
          break;
        }
      }

      if (!foundUnclaimed) {
        const tail = uid
          .replace(/[^a-zA-Z0-9]/g, '')
          .toUpperCase()
          .slice(-6)
          .padStart(6, 'X');
        chosenStudentId = `SB-${tail}`;
      }

      const assignedRole: UserRole = isTrustedTeacher ? 'teacher' : 'student';
      const defaultAvatar: AvatarId = 'navy-owl';
      const defaultAvailability: AvailabilityStatus = 'online';
      const emptyStats = createEmptyStudentStats();
      const nowISO = new Date().toISOString();

      tx.set(doc(db, 'studentIds', chosenStudentId), {
        studentId: chosenStudentId,
        uid,
        displayName,
        avatarId: defaultAvatar,
        availability: defaultAvailability,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(userDocRef, {
        uid,
        studentId: chosenStudentId,
        displayName,
        avatarId: defaultAvatar,
        availability: defaultAvailability,
        role: assignedRole,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(privateDocRef, {
        uid,
        studentId: chosenStudentId,
        email,
        role: assignedRole,
        stats: emptyStats,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const publicProfile: StudentPublicProfile = {
        uid,
        studentId: chosenStudentId,
        displayName,
        avatarId: defaultAvatar,
        availability: defaultAvailability,
        role: assignedRole,
        createdAtISO: nowISO,
        updatedAtISO: nowISO,
      };

      const privateProfile: StudentPrivateProfile = {
        uid,
        studentId: chosenStudentId,
        email,
        role: assignedRole,
        stats: emptyStats,
        createdAtISO: nowISO,
        updatedAtISO: nowISO,
      };

      return { publicProfile, privateProfile, role: assignedRole };
    });

    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateStudentProfile(params: {
  user: User;
  studentId: string;
  displayName: string;
  avatarId: AvatarId;
  availability: AvailabilityStatus;
}): Promise<{
  displayName: string;
  avatarId: AvatarId;
  availability: AvailabilityStatus;
  updatedAtISO: string;
}> {
  const cleanName = params.displayName.trim().slice(0, 80);
  if (!cleanName) {
    throw new Error('Display name cannot be empty.');
  }
  const cleanAvatar = sanitizeAvatarId(params.avatarId);
  const cleanAvailability = sanitizeAvailability(params.availability);
  const uid = params.user.uid;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      displayName: cleanName,
      avatarId: cleanAvatar,
      availability: cleanAvailability,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'studentIds', params.studentId), {
      displayName: cleanName,
      avatarId: cleanAvatar,
      availability: cleanAvailability,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    if (params.user.displayName !== cleanName) {
      try {
        await updateProfile(params.user, { displayName: cleanName });
      } catch {
        // Non-blocking Auth profile displayName sync
      }
    }

    return {
      displayName: cleanName,
      avatarId: cleanAvatar,
      availability: cleanAvailability,
      updatedAtISO: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function loadUserIndividualAttempts(
  uid: string
): Promise<PracticeAttempt[]> {
  try {
    const q = query(
      collection(db, 'individualAttempts'),
      where('uid', '==', uid)
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d, idx) => normalizeAttempt({ ...d.data(), id: d.id }, idx + 1))
      .filter((a): a is PracticeAttempt => a !== null)
      .sort((a, b) => Date.parse(a.dateISO) - Date.parse(b.dateISO));
    return items.map((item, idx) => ({
      ...item,
      attemptNumber: idx + 1,
      isDemo: false,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'individualAttempts');
  }
}

export async function saveUserIndividualAttempt(params: {
  uid: string;
  studentId: string;
  attempt: PracticeAttempt;
  updatedStats: StudentPrivateStats;
}): Promise<void> {
  const { uid, studentId, attempt, updatedStats } = params;
  const dateKey = getKuchingDateKey(attempt.dateISO);
  const activityId = `${uid}_${dateKey}`;
  const attemptRef = doc(db, 'individualAttempts', attempt.id);
  const privateRef = doc(db, 'users', uid, 'private', 'info');
  const activityRef = doc(db, 'dailyActivity', activityId);

  try {
    await runTransaction(db, async (tx) => {
      const activitySnap = await tx.get(activityRef);
      const prevIndividual = activitySnap.exists()
        ? Math.max(0, Math.round(Number(activitySnap.data()?.individualCount) || 0))
        : 0;
      const prevGroup = activitySnap.exists()
        ? Math.max(0, Math.round(Number(activitySnap.data()?.groupCount) || 0))
        : 0;

      tx.set(attemptRef, {
        id: attempt.id,
        uid,
        studentId,
        attemptNumber: attempt.attemptNumber,
        dateISO: attempt.dateISO,
        topic: attempt.topic.slice(0, 200),
        category: attempt.category,
        difficulty: attempt.difficulty,
        durationSeconds: Math.max(1, Math.round(attempt.durationSeconds)),
        overallScore: Math.max(0, Math.min(100, Math.round(attempt.overallScore))),
        fluencyScore: Math.max(0, Math.min(100, Math.round(attempt.fluencyScore))),
        pronunciationScore: Math.max(
          0,
          Math.min(100, Math.round(attempt.pronunciationScore))
        ),
        grammarScore: Math.max(0, Math.min(100, Math.round(attempt.grammarScore))),
        vocabularyScore: Math.max(
          0,
          Math.min(100, Math.round(attempt.vocabularyScore))
        ),
        proficiencyLevel: attempt.proficiencyLevel.slice(0, 80),
        transcript: attempt.transcript.slice(0, 8000),
        summary: attempt.summary.slice(0, 1500),
        strengths: attempt.strengths.slice(0, 10).map((s) => s.slice(0, 300)),
        areasForImprovement: attempt.areasForImprovement
          .slice(0, 10)
          .map((s) => s.slice(0, 300)),
        actionableTips: attempt.actionableTips
          .slice(0, 10)
          .map((s) => s.slice(0, 300)),
        source: attempt.source === 'fallback' ? 'fallback' : 'gemini',
        createdAt: serverTimestamp(),
      });

      if (activitySnap.exists()) {
        tx.update(activityRef, {
          individualCount: prevIndividual + 1,
          groupCount: prevGroup,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(activityRef, {
          id: activityId,
          uid,
          studentId,
          dateKey,
          timezone: 'Asia/Kuching',
          individualCount: 1,
          groupCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(privateRef, {
        stats: {
          ...updatedStats,
          lastPracticeDateKuching: dateKey,
        },
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `individualAttempts/${attempt.id}`
    );
  }
}

export async function loadUserVocabulary(uid: string): Promise<VocabularyWord[]> {
  try {
    const q = query(
      collection(db, 'users', uid, 'vocabulary'),
      orderBy('addedAtISO', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d, idx) => normalizeVocabularyWord({ ...d.data(), id: d.id }, idx + 1))
      .filter((w): w is VocabularyWord => w !== null)
      .map((w) => ({ ...w, isDemo: false }));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.LIST,
      `users/${uid}/vocabulary`
    );
  }
}

export async function saveUserVocabularyWord(
  uid: string,
  word: VocabularyWord
): Promise<void> {
  const path = `users/${uid}/vocabulary/${word.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'vocabulary', word.id), {
      id: word.id,
      uid,
      word: word.word.slice(0, 120),
      pronunciation: word.pronunciation.slice(0, 120),
      definition: word.definition.slice(0, 500),
      example: word.example.slice(0, 500),
      category: word.category.slice(0, 60),
      addedAtISO: word.addedAtISO,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserVocabularyWord(
  uid: string,
  wordId: string
): Promise<void> {
  const path = `users/${uid}/vocabulary/${wordId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'vocabulary', wordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToDailyActivity(
  uid: string,
  callbacks: {
    onData: (records: DailyActivityRecord[]) => void;
    onError?: (message: string) => void;
  }
): () => void {
  const q = query(collection(db, 'dailyActivity'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list: DailyActivityRecord[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            uid: String(data.uid || uid),
            studentId: String(data.studentId || ''),
            dateKey: String(data.dateKey || ''),
            timezone: 'Asia/Kuching' as const,
            individualCount: Math.max(
              0,
              Math.round(Number(data.individualCount) || 0)
            ),
            groupCount: Math.max(0, Math.round(Number(data.groupCount) || 0)),
            createdAtISO: timestampToISO(data.createdAt),
            updatedAtISO: timestampToISO(data.updatedAt),
          };
        })
        .filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item.dateKey))
        .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
      callbacks.onData(list);
    },
    (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(
        'Firestore Error: ',
        JSON.stringify({
          error: msg,
          operationType: OperationType.LIST,
          path: 'dailyActivity',
          userId: auth.currentUser?.uid,
        })
      );
      callbacks.onError?.('Unable to load daily speaking streak calendar right now.');
    }
  );
}

