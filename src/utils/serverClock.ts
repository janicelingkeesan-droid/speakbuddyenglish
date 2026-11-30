export const INDIVIDUAL_PREP_SECONDS = 120; // 2 minutes
export const INDIVIDUAL_SPEAKING_SECONDS = 180; // 3 minutes
export const GROUP_PREP_SECONDS = 180; // 3 minutes

export function getGroupDiscussionLimits(participantCount: number): {
  minSeconds: number;
  maxSeconds: number;
} {
  if (participantCount >= 4) {
    return { minSeconds: 480, maxSeconds: 720 }; // 8 min minimum, 12 min maximum
  }
  return { minSeconds: 420, maxSeconds: 540 }; // 7 min minimum, 9 min maximum (3 participants)
}

export function computeRemainingSeconds(
  targetEndMs: number | null | undefined,
  authoritativeNowMs: number
): number {
  if (typeof targetEndMs !== 'number' || !Number.isFinite(targetEndMs)) {
    return 0;
  }
  const diffMs = targetEndMs - authoritativeNowMs;
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / 1000);
}

export function computeElapsedSeconds(
  startedAtMs: number | null | undefined,
  authoritativeNowMs: number,
  maxSeconds?: number
): number {
  if (typeof startedAtMs !== 'number' || !Number.isFinite(startedAtMs)) {
    return 0;
  }
  const diffSec = Math.max(0, Math.floor((authoritativeNowMs - startedAtMs) / 1000));
  if (typeof maxSeconds === 'number' && Number.isFinite(maxSeconds)) {
    return Math.min(maxSeconds, diffSec);
  }
  return diffSec;
}

let cachedOffsetMs = 0;
let lastSyncAtClientMs = 0;

export function getClockOffsetMs(): number {
  return cachedOffsetMs;
}

export function getAuthoritativeNowMs(): number {
  return Date.now() + cachedOffsetMs;
}

export async function syncServerClock(force = false): Promise<{
  offsetMs: number;
  serverNowMs: number;
  dateKeyKuching: string;
}> {
  const clientBefore = Date.now();
  if (!force && lastSyncAtClientMs > 0 && clientBefore - lastSyncAtClientMs < 30_000) {
    return {
      offsetMs: cachedOffsetMs,
      serverNowMs: clientBefore + cachedOffsetMs,
      dateKeyKuching: new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kuching',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(clientBefore + cachedOffsetMs)),
    };
  }

  try {
    const t0 = Date.now();
    const res = await fetch('/api/time', { cache: 'no-store' });
    const t1 = Date.now();
    if (!res.ok) {
      throw new Error('Server time unavailable');
    }
    const data = (await res.json()) as {
      serverNowMs?: number;
      dateKeyKuching?: string;
    };
    if (typeof data.serverNowMs === 'number' && Number.isFinite(data.serverNowMs)) {
      const rtt = Math.max(0, t1 - t0);
      const estimatedServerAtT1 = data.serverNowMs + Math.round(rtt / 2);
      cachedOffsetMs = estimatedServerAtT1 - t1;
      lastSyncAtClientMs = t1;
      return {
        offsetMs: cachedOffsetMs,
        serverNowMs: t1 + cachedOffsetMs,
        dateKeyKuching:
          typeof data.dateKeyKuching === 'string' && data.dateKeyKuching
            ? data.dateKeyKuching
            : new Date(t1 + cachedOffsetMs).toISOString().slice(0, 10),
      };
    }
  } catch {
    // Keep last known offset (or 0) gracefully when offline
  }

  const now = Date.now() + cachedOffsetMs;
  return {
    offsetMs: cachedOffsetMs,
    serverNowMs: now,
    dateKeyKuching: new Date(now).toISOString().slice(0, 10),
  };
}
