import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AchievementRecord,
  AchievementSummary,
  ComputedAchievement,
} from '../types';

const DEMO_ACHIEVEMENTS_KEY = 'speakbuddy_demo_achievements_v1';
const SEEN_UNLOCKS_PREFIX = 'speakbuddy_seen_unlocks_v1_';

function toISO(val: unknown): string | undefined {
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

export function loadSeenUnlockIds(scopeKey: string): Set<string> {
  try {
    const raw = localStorage.getItem(`${SEEN_UNLOCKS_PREFIX}${scopeKey}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is string => typeof v === 'string'));
  } catch {
    return new Set();
  }
}

export function persistSeenUnlockId(scopeKey: string, achievementId: string): Set<string> {
  const next = loadSeenUnlockIds(scopeKey);
  next.add(achievementId);
  try {
    localStorage.setItem(
      `${SEEN_UNLOCKS_PREFIX}${scopeKey}`,
      JSON.stringify(Array.from(next))
    );
  } catch {
    // Ignore storage quota issues
  }
  return next;
}

export function clearDemoAchievementStorage(): void {
  try {
    localStorage.removeItem(DEMO_ACHIEVEMENTS_KEY);
    localStorage.removeItem(`${SEEN_UNLOCKS_PREFIX}demo`);
  } catch {
    // Ignore storage errors
  }
}

export function loadDemoAchievementsMap(): Record<string, AchievementRecord> {
  try {
    const raw = localStorage.getItem(DEMO_ACHIEVEMENTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, AchievementRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveDemoAchievementsFromSummary(
  summary: AchievementSummary
): Record<string, AchievementRecord> {
  const existing = loadDemoAchievementsMap();
  const next: Record<string, AchievementRecord> = { ...existing };
  const nowISO = new Date().toISOString();

  for (const item of summary.achievements) {
    const prev = existing[item.id];
    next[item.id] = {
      achievementId: item.id,
      uid: 'demo',
      unlocked: prev?.unlocked ? true : item.unlocked,
      unlockedAt: prev?.unlockedAt ?? item.unlockedAt,
      progress: item.progress,
      target: item.target,
      celebrated: prev?.celebrated ? true : item.celebrated,
      lastUpdatedAtISO: nowISO,
    };
  }

  try {
    localStorage.setItem(DEMO_ACHIEVEMENTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function subscribeToUserAchievements(
  uid: string,
  callbacks: {
    onData: (records: Record<string, AchievementRecord>) => void;
    onError?: (message: string) => void;
  }
): () => void {
  const ref = collection(db, 'users', uid, 'achievements');
  return onSnapshot(
    ref,
    (snap) => {
      const map: Record<string, AchievementRecord> = {};
      for (const docSnap of snap.docs) {
        const data = docSnap.data() as Record<string, unknown>;
        const unlocked = Boolean(data.unlocked);
        const unlockedAtRaw =
          typeof data.unlockedAt === 'string' && data.unlockedAt.trim()
            ? data.unlockedAt.trim()
            : null;
        map[docSnap.id] = {
          achievementId: String(data.achievementId || docSnap.id),
          uid: String(data.uid || uid),
          unlocked,
          unlockedAt: unlocked ? unlockedAtRaw ?? new Date().toISOString() : null,
          progress: Math.max(0, Math.round(Number(data.progress) || 0)),
          target: Math.max(1, Math.round(Number(data.target) || 1)),
          celebrated: Boolean(data.celebrated),
          lastUpdatedAtISO: toISO(data.lastUpdatedAt),
        };
      }
      callbacks.onData(map);
    },
    (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(
        'Firestore Error: ',
        JSON.stringify({
          error: msg,
          operationType: OperationType.LIST,
          path: `users/${uid}/achievements`,
          userId: auth.currentUser?.uid,
        })
      );
      callbacks.onError?.('Unable to sync your achievements right now.');
    }
  );
}

/**
 * Syncs newly computed achievement progress & unlocks into `users/{uid}/achievements/{achievementId}`
 * idempotently, preserving original `unlockedAt` timestamps and existing `celebrated` flags.
 */
export async function syncUserAchievements(
  uid: string,
  achievements: ComputedAchievement[],
  persistedMap: Record<string, AchievementRecord>
): Promise<void> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return;

  const batch = writeBatch(db);
  let pendingWrites = 0;

  for (const item of achievements) {
    const existing = persistedMap[item.id];
    const shouldPersist =
      item.progress > 0 || item.unlocked || Boolean(existing);

    if (!shouldPersist) continue;

    const targetUnlocked = Boolean(existing?.unlocked || item.unlocked);
    const targetUnlockedAt = targetUnlocked
      ? existing?.unlockedAt ?? item.unlockedAt ?? new Date().toISOString()
      : null;
    const targetCelebrated = Boolean(existing?.celebrated || item.celebrated);
    const targetProgress = targetUnlocked ? item.target : item.progress;

    const needsCreate = !existing;
    const needsUpdate =
      Boolean(existing) &&
      (existing!.unlocked !== targetUnlocked ||
        existing!.progress !== targetProgress ||
        existing!.celebrated !== targetCelebrated ||
        (targetUnlocked && !existing!.unlockedAt));

    if (!needsCreate && !needsUpdate) continue;

    const docRef = doc(db, 'users', uid, 'achievements', item.id);
    const payload = {
      achievementId: item.id,
      uid,
      unlocked: targetUnlocked,
      unlockedAt: targetUnlockedAt,
      progress: targetProgress,
      target: item.target,
      celebrated: targetCelebrated,
      lastUpdatedAt: serverTimestamp(),
    };

    if (needsCreate) {
      batch.set(docRef, payload);
    } else {
      batch.update(docRef, payload);
    }
    pendingWrites += 1;
  }

  if (pendingWrites === 0) return;

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `users/${uid}/achievements`
    );
  }
}

export async function markAchievementCelebratedInFirestore(
  uid: string,
  achievement: ComputedAchievement,
  existing?: AchievementRecord
): Promise<void> {
  persistSeenUnlockId(uid, achievement.id);
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return;

  const docRef = doc(db, 'users', uid, 'achievements', achievement.id);
  const unlockedAt =
    existing?.unlockedAt ?? achievement.unlockedAt ?? new Date().toISOString();

  try {
    if (existing) {
      if (existing.celebrated) return;
      await updateDoc(docRef, {
        achievementId: achievement.id,
        uid,
        unlocked: true,
        unlockedAt,
        progress: achievement.target,
        target: achievement.target,
        celebrated: true,
        lastUpdatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        achievementId: achievement.id,
        uid,
        unlocked: true,
        unlockedAt,
        progress: achievement.target,
        target: achievement.target,
        celebrated: true,
        lastUpdatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `users/${uid}/achievements/${achievement.id}`
    );
  }
}
