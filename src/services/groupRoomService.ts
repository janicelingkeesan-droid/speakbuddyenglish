import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { GROUP_DISCUSSION_TOPICS } from '../data/demoData';
import {
  FirestoreGroupSessionRecord,
  GroupAttemptRecord,
  GroupRoomParticipant,
  GroupRoomPhase,
  GroupRoomRecord,
  GroupRoomResponseRecord,
  GroupSessionParticipantResult,
  RoomInvitationRecord,
  StudentPrivateStats,
  StudentPublicProfile,
  TopicCategory,
} from '../types';
import { sanitizeAvatarId } from './profileService';
import {
  GROUP_PREP_SECONDS,
  getAuthoritativeNowMs,
  getGroupDiscussionLimits,
  syncServerClock,
} from '../utils/serverClock';
import { getKuchingDateKey } from '../utils/storage';

const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function generateCandidateRoomCode(): string {
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return `SB-${suffix}`;
}

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

function toISO(val: unknown): string {
  if (!val) return new Date().toISOString();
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
      return new Date().toISOString();
    }
  }
  if (typeof val === 'string' && !Number.isNaN(Date.parse(val))) {
    return val;
  }
  return new Date().toISOString();
}

function toOptionalMs(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val;
  }
  return null;
}

const VALID_CATEGORIES: TopicCategory[] = [
  'Education',
  'Technology',
  'Environment',
  'Society',
  'Daily Life',
  'Current Issues',
];

function sanitizeCategory(val: unknown): TopicCategory {
  return VALID_CATEGORIES.includes(val as TopicCategory)
    ? (val as TopicCategory)
    : 'Education';
}

function logGroupListenerError(error: unknown, path: string): string {
  const msg = error instanceof Error ? error.message : String(error);
  console.error(
    'Firestore Error: ',
    JSON.stringify({
      error: msg,
      operationType: OperationType.LIST,
      path,
      userId: auth.currentUser?.uid,
    })
  );
  if (msg.toLowerCase().includes('permission')) {
    return 'Permission denied while syncing group rooms. Please verify rules deployment.';
  }
  return 'Unable to sync group room data right now. Please check your connection.';
}

export function mapRoomDoc(id: string, data: Record<string, unknown>): GroupRoomRecord {
  const rawPhase = String(data.sessionStatus || 'waiting');
  const sessionStatus: GroupRoomPhase =
    rawPhase === 'preparation' ||
    rawPhase === 'discussion' ||
    rawPhase === 'completed' ||
    rawPhase === 'cancelled'
      ? rawPhase
      : 'waiting';

  const rawStatus = String(data.status || 'waiting');
  const status: GroupRoomRecord['status'] =
    rawStatus === 'active' ||
    rawStatus === 'completed' ||
    rawStatus === 'cancelled'
      ? rawStatus
      : 'waiting';

  const participantUids = Array.isArray(data.participantUids)
    ? data.participantUids.map((u) => String(u)).filter(Boolean)
    : [];

  const rawParticipants = Array.isArray(data.participants) ? data.participants : [];
  const participants: GroupRoomParticipant[] = rawParticipants
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .map((p) => ({
      uid: String(p.uid || ''),
      studentId: String(p.studentId || 'SB-UNKNOWN'),
      displayName: String(p.displayName || 'Student'),
      avatarId: sanitizeAvatarId(p.avatarId),
      joinedAtISO: toISO(p.joinedAtISO),
    }));

  const guidingPoints = Array.isArray(data.guidingPoints)
    ? data.guidingPoints.map((g) => String(g)).filter(Boolean)
    : [];

  const count = participantUids.length;
  const fallbackLimits = getGroupDiscussionLimits(Math.max(3, count));

  return {
    id,
    roomCode: String(data.roomCode || ''),
    hostUid: String(data.hostUid || ''),
    hostStudentId: String(data.hostStudentId || ''),
    hostName: String(data.hostName || 'Host'),
    participantUids,
    participants,
    participantCount: Math.max(0, Number(data.participantCount ?? count) || 0),
    minParticipants: 3,
    maxParticipants: 4,
    topicId: String(data.topicId || 'grp-1'),
    topic: String(data.topic || 'Group Speaking Room'),
    category: sanitizeCategory(data.category),
    prompt: String(data.prompt || ''),
    guidingPoints,
    status,
    sessionStatus,
    prepDurationSeconds: Number(data.prepDurationSeconds || GROUP_PREP_SECONDS),
    minDiscussionSeconds: Number(data.minDiscussionSeconds || fallbackLimits.minSeconds),
    maxDiscussionSeconds: Number(data.maxDiscussionSeconds || fallbackLimits.maxSeconds),
    preparationStartedAtMs: toOptionalMs(data.preparationStartedAtMs),
    preparationEndsAtMs: toOptionalMs(data.preparationEndsAtMs),
    discussionStartedAtMs: toOptionalMs(data.discussionStartedAtMs),
    minimumDiscussionEndsAtMs: toOptionalMs(data.minimumDiscussionEndsAtMs),
    maximumDiscussionEndsAtMs: toOptionalMs(data.maximumDiscussionEndsAtMs),
    completedAtMs: toOptionalMs(data.completedAtMs),
    createdAtISO: toISO(data.createdAt),
    updatedAtISO: toISO(data.updatedAt),
  };
}

export function mapRoomResponseDoc(
  id: string,
  data: Record<string, unknown>
): GroupRoomResponseRecord {
  return {
    id,
    roomId: String(data.roomId || ''),
    uid: String(data.uid || ''),
    studentId: String(data.studentId || ''),
    displayName: String(data.displayName || 'Student'),
    avatarId: sanitizeAvatarId(data.avatarId),
    turnNumber: Math.max(1, Math.round(Number(data.turnNumber) || 1)),
    transcript: String(data.transcript || ''),
    durationSeconds: Math.max(1, Math.round(Number(data.durationSeconds) || 15)),
    hasAudioEvidence: Boolean(data.hasAudioEvidence),
    submittedAtISO: toISO(data.submittedAtISO || data.createdAt),
  };
}

export function mapGroupSessionDoc(
  id: string,
  data: Record<string, unknown>
): FirestoreGroupSessionRecord {
  const rawResults = Array.isArray(data.participantResults)
    ? data.participantResults
    : [];
  const participantResults: GroupSessionParticipantResult[] = rawResults
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
    .map((r) => ({
      uid: String(r.uid || ''),
      studentId: String(r.studentId || ''),
      displayName: String(r.displayName || 'Student'),
      assessed: Boolean(r.assessed),
      evidenceStatus:
        r.evidenceStatus === 'assessed' ? 'assessed' : 'no_submission',
      evidenceType:
        r.evidenceType === 'audio_and_transcript'
          ? 'audio_and_transcript'
          : r.evidenceType === 'transcript_only'
            ? 'transcript_only'
            : 'none',
      turnCount: Math.max(0, Math.round(Number(r.turnCount) || 0)),
      totalDurationSeconds: Math.max(
        0,
        Math.round(Number(r.totalDurationSeconds) || 0)
      ),
      contributionScore:
        typeof r.contributionScore === 'number' ? r.contributionScore : null,
      collaborativeScore:
        typeof r.collaborativeScore === 'number' ? r.collaborativeScore : null,
      overallGroupScore:
        typeof r.overallGroupScore === 'number' ? r.overallGroupScore : null,
      proficiencyLevel:
        typeof r.proficiencyLevel === 'string' ? r.proficiencyLevel : null,
      summary: String(r.summary || ''),
      groupHighlights: Array.isArray(r.groupHighlights)
        ? r.groupHighlights.map((x) => String(x)).filter(Boolean)
        : [],
      actionableTips: Array.isArray(r.actionableTips)
        ? r.actionableTips.map((x) => String(x)).filter(Boolean)
        : [],
      source: r.source === 'fallback' ? 'fallback' : 'gemini',
    }));

  return {
    id,
    roomId: String(data.roomId || ''),
    roomCode: String(data.roomCode || ''),
    hostUid: String(data.hostUid || ''),
    participantUids: Array.isArray(data.participantUids)
      ? data.participantUids.map((u) => String(u)).filter(Boolean)
      : [],
    participantResults,
    topic: String(data.topic || 'Group Speaking Session'),
    category: sanitizeCategory(data.category),
    overallGroupScore:
      typeof data.overallGroupScore === 'number' ? data.overallGroupScore : null,
    preparationSeconds: Math.max(0, Number(data.preparationSeconds) || 0),
    discussionSeconds: Math.max(0, Number(data.discussionSeconds) || 0),
    assessmentSummary: String(data.assessmentSummary || ''),
    completedAtISO: toISO(data.completedAtISO || data.createdAt),
  };
}

export function mapGroupAttemptDoc(
  id: string,
  data: Record<string, unknown>
): GroupAttemptRecord {
  return {
    id,
    uid: String(data.uid || ''),
    studentId: String(data.studentId || ''),
    sessionId: String(data.sessionId || ''),
    roomId: String(data.roomId || ''),
    participantUids: Array.isArray(data.participantUids)
      ? data.participantUids.map((u) => String(u)).filter(Boolean)
      : [],
    topic: String(data.topic || 'Group Speaking Session'),
    category: sanitizeCategory(data.category),
    durationSeconds: Math.max(1, Math.round(Number(data.durationSeconds) || 30)),
    contributionScore: Math.round(Number(data.contributionScore) || 0),
    collaborativeScore: Math.round(Number(data.collaborativeScore) || 0),
    overallGroupScore: Math.round(Number(data.overallGroupScore) || 0),
    proficiencyLevel: String(data.proficiencyLevel || 'CEFR B2 · MUET Band 4'),
    transcript: String(data.transcript || ''),
    summary: String(data.summary || ''),
    groupHighlights: Array.isArray(data.groupHighlights)
      ? data.groupHighlights.map((x) => String(x)).filter(Boolean)
      : [],
    actionableTips: Array.isArray(data.actionableTips)
      ? data.actionableTips.map((x) => String(x)).filter(Boolean)
      : [],
    evidenceType:
      data.evidenceType === 'audio_and_transcript'
        ? 'audio_and_transcript'
        : 'transcript_only',
    source: data.source === 'fallback' ? 'fallback' : 'gemini',
    dateISO: toISO(data.dateISO || data.createdAt),
  };
}

export function subscribeToGroupUserWorkspace(
  uid: string,
  callbacks: {
    onRooms: (rooms: GroupRoomRecord[]) => void;
    onGroupSessions: (sessions: FirestoreGroupSessionRecord[]) => void;
    onGroupAttempts: (attempts: GroupAttemptRecord[]) => void;
    onOutgoingInvites: (invites: RoomInvitationRecord[]) => void;
    onError?: (msg: string) => void;
  }
): () => void {
  const unsubs: Array<() => void> = [];

  unsubs.push(
    onSnapshot(
      query(collection(db, 'rooms'), where('participantUids', 'array-contains', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => mapRoomDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => Date.parse(b.updatedAtISO) - Date.parse(a.updatedAtISO));
        callbacks.onRooms(list);
      },
      (err) => callbacks.onError?.(logGroupListenerError(err, 'rooms'))
    )
  );

  unsubs.push(
    onSnapshot(
      query(
        collection(db, 'groupSessions'),
        where('participantUids', 'array-contains', uid)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => mapGroupSessionDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => Date.parse(b.completedAtISO) - Date.parse(a.completedAtISO));
        callbacks.onGroupSessions(list);
      },
      (err) => callbacks.onError?.(logGroupListenerError(err, 'groupSessions'))
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'groupAttempts'), where('uid', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => mapGroupAttemptDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => Date.parse(b.dateISO) - Date.parse(a.dateISO));
        callbacks.onGroupAttempts(list);
      },
      (err) => callbacks.onError?.(logGroupListenerError(err, 'groupAttempts'))
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'roomInvitations'), where('fromUid', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            const rawStatus = String(data.status || 'pending');
            const status: RoomInvitationRecord['status'] =
              rawStatus === 'accepted' ||
              rawStatus === 'declined' ||
              rawStatus === 'cancelled'
                ? rawStatus
                : 'pending';
            return {
              id: d.id,
              roomId: String(data.roomId || ''),
              roomCode: String(data.roomCode || ''),
              fromUid: String(data.fromUid || ''),
              fromStudentId: String(data.fromStudentId || ''),
              fromName: String(data.fromName || 'Friend'),
              toUid: String(data.toUid || ''),
              toStudentId: String(data.toStudentId || ''),
              topic: String(data.topic || ''),
              status,
              createdAtISO: toISO(data.createdAt),
              updatedAtISO: toISO(data.updatedAt),
            };
          })
          .sort((a, b) => Date.parse(b.updatedAtISO) - Date.parse(a.updatedAtISO));
        callbacks.onOutgoingInvites(list);
      },
      (err) => callbacks.onError?.(logGroupListenerError(err, 'roomInvitations(fromUid)'))
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

export function subscribeToActiveRoom(
  roomId: string,
  callbacks: {
    onRoom: (room: GroupRoomRecord | null) => void;
    onResponses: (responses: GroupRoomResponseRecord[]) => void;
    onError?: (msg: string) => void;
  }
): () => void {
  const unsubRoom = onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => {
      if (!snap.exists()) {
        callbacks.onRoom(null);
        return;
      }
      callbacks.onRoom(mapRoomDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    (err) => callbacks.onError?.(logGroupListenerError(err, `rooms/${roomId}`))
  );

  const unsubResponses = onSnapshot(
    collection(db, 'rooms', roomId, 'responses'),
    (snap) => {
      const list = snap.docs
        .map((d) => mapRoomResponseDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => Date.parse(a.submittedAtISO) - Date.parse(b.submittedAtISO));
      callbacks.onResponses(list);
    },
    (err) =>
      callbacks.onError?.(logGroupListenerError(err, `rooms/${roomId}/responses`))
  );

  return () => {
    unsubRoom();
    unsubResponses();
  };
}

export async function createGroupRoom(params: {
  myProfile: StudentPublicProfile;
  topicId?: string;
}): Promise<GroupRoomRecord> {
  const topicItem =
    GROUP_DISCUSSION_TOPICS.find((t) => t.id === params.topicId) ??
    GROUP_DISCUSSION_TOPICS[0];
  const roomId = `room_${params.myProfile.uid.slice(0, 8)}_${Date.now()}`;
  const nowISO = new Date().toISOString();

  const participant: GroupRoomParticipant = {
    uid: params.myProfile.uid,
    studentId: params.myProfile.studentId,
    displayName: params.myProfile.displayName.slice(0, 80),
    avatarId: sanitizeAvatarId(params.myProfile.avatarId),
    joinedAtISO: nowISO,
  };

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidateCode = generateCandidateRoomCode();
    try {
      await runTransaction(db, async (tx) => {
        const codeRef = doc(db, 'roomCodes', candidateCode);
        const codeSnap = await tx.get(codeRef);
        if (codeSnap.exists()) {
          throw new Error('CODE_COLLISION');
        }

        const roomRef = doc(db, 'rooms', roomId);
        tx.set(codeRef, {
          roomCode: candidateCode,
          roomId,
          hostUid: params.myProfile.uid,
          status: 'waiting',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(roomRef, {
          id: roomId,
          roomCode: candidateCode,
          hostUid: params.myProfile.uid,
          hostStudentId: params.myProfile.studentId,
          hostName: params.myProfile.displayName.slice(0, 80),
          participantUids: [params.myProfile.uid],
          participants: [participant],
          participantCount: 1,
          minParticipants: 3,
          maxParticipants: 4,
          topicId: topicItem.id,
          topic: topicItem.title,
          category: topicItem.category,
          prompt: topicItem.prompt,
          guidingPoints: topicItem.angles,
          status: 'waiting',
          sessionStatus: 'waiting',
          prepDurationSeconds: GROUP_PREP_SECONDS,
          minDiscussionSeconds: 420,
          maxDiscussionSeconds: 540,
          preparationStartedAtMs: null,
          preparationEndsAtMs: null,
          discussionStartedAtMs: null,
          minimumDiscussionEndsAtMs: null,
          maximumDiscussionEndsAtMs: null,
          completedAtMs: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      const createdSnap = await getDoc(doc(db, 'rooms', roomId));
      if (createdSnap.exists()) {
        return mapRoomDoc(createdSnap.id, createdSnap.data() as Record<string, unknown>);
      }
      return {
        id: roomId,
        roomCode: candidateCode,
        hostUid: params.myProfile.uid,
        hostStudentId: params.myProfile.studentId,
        hostName: params.myProfile.displayName,
        participantUids: [params.myProfile.uid],
        participants: [participant],
        participantCount: 1,
        minParticipants: 3,
        maxParticipants: 4,
        topicId: topicItem.id,
        topic: topicItem.title,
        category: topicItem.category,
        prompt: topicItem.prompt,
        guidingPoints: topicItem.angles,
        status: 'waiting',
        sessionStatus: 'waiting',
        prepDurationSeconds: GROUP_PREP_SECONDS,
        minDiscussionSeconds: 420,
        maxDiscussionSeconds: 540,
        preparationStartedAtMs: null,
        preparationEndsAtMs: null,
        discussionStartedAtMs: null,
        minimumDiscussionEndsAtMs: null,
        maximumDiscussionEndsAtMs: null,
        completedAtMs: null,
        createdAtISO: nowISO,
        updatedAtISO: nowISO,
      };
    } catch (error) {
      if (error instanceof Error && error.message === 'CODE_COLLISION') {
        continue;
      }
      handleFirestoreError(error, OperationType.WRITE, `rooms/${roomId}`);
    }
  }

  throw new Error('Could not generate a unique room code. Please try again.');
}

export async function joinGroupRoomById(params: {
  roomId: string;
  myProfile: StudentPublicProfile;
}): Promise<GroupRoomRecord> {
  const roomRef = doc(db, 'rooms', params.roomId);
  const myUid = params.myProfile.uid;

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        throw new Error('This group room no longer exists.');
      }
      const data = snap.data() as Record<string, unknown>;
      const mapped = mapRoomDoc(snap.id, data);

      if (mapped.participantUids.includes(myUid)) {
        return;
      }
      if (mapped.status !== 'waiting' || mapped.sessionStatus !== 'waiting') {
        throw new Error(
          'This session has already started or ended and is no longer accepting new participants.'
        );
      }
      if (mapped.participantUids.length >= 4) {
        throw new Error('This room is already full (maximum 4 participants).');
      }

      const nextUids = [...mapped.participantUids, myUid];
      const nextParticipant: GroupRoomParticipant = {
        uid: myUid,
        studentId: params.myProfile.studentId,
        displayName: params.myProfile.displayName.slice(0, 80),
        avatarId: sanitizeAvatarId(params.myProfile.avatarId),
        joinedAtISO: new Date().toISOString(),
      };
      const nextParticipants = [
        ...mapped.participants.filter((p) => p.uid !== myUid),
        nextParticipant,
      ];

      tx.update(roomRef, {
        participantUids: nextUids,
        participants: nextParticipants,
        participantCount: nextUids.length,
        updatedAt: serverTimestamp(),
      });
    });

    const refreshed = await getDoc(roomRef);
    if (!refreshed.exists()) {
      throw new Error('Room could not be loaded after joining.');
    }
    return mapRoomDoc(refreshed.id, refreshed.data() as Record<string, unknown>);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('longer exists') ||
        error.message.includes('already started') ||
        error.message.includes('already full'))
    ) {
      throw error;
    }
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission')) {
      throw new Error(
        'This room is no longer accepting new participants or is inaccessible.'
      );
    }
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${params.roomId}`);
  }
}

export async function joinGroupRoomByCode(params: {
  roomCodeInput: string;
  myProfile: StudentPublicProfile;
}): Promise<GroupRoomRecord> {
  const cleanCode = normalizeRoomCode(params.roomCodeInput);
  if (!/^[A-Z0-9\-]{4,20}$/.test(cleanCode)) {
    throw new Error('Enter a valid Room Code (for example SB-7K4M2P).');
  }

  let codeSnap;
  try {
    codeSnap = await getDoc(doc(db, 'roomCodes', cleanCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `roomCodes/${cleanCode}`);
  }

  if (!codeSnap.exists()) {
    throw new Error(`No group room was found with code "${cleanCode}".`);
  }

  const codeData = codeSnap.data() as Record<string, unknown>;
  const roomId = String(codeData.roomId || '');
  if (!roomId) {
    throw new Error(`Room code "${cleanCode}" is invalid.`);
  }

  return joinGroupRoomById({ roomId, myProfile: params.myProfile });
}

export async function acceptRoomInvitationAndJoin(params: {
  invitation: RoomInvitationRecord;
  myProfile: StudentPublicProfile;
}): Promise<GroupRoomRecord> {
  const room = await joinGroupRoomById({
    roomId: params.invitation.roomId,
    myProfile: params.myProfile,
  });

  if (params.invitation.status === 'pending') {
    try {
      await updateDoc(doc(db, 'roomInvitations', params.invitation.id), {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if already updated
    }
  }

  return room;
}

export async function declineRoomInvitation(inviteId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'roomInvitations', inviteId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `roomInvitations/${inviteId}`);
  }
}

export async function cancelOutgoingRoomInvitation(inviteId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'roomInvitations', inviteId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `roomInvitations/${inviteId}`);
  }
}

export async function sendRoomInvitationToFriend(params: {
  room: GroupRoomRecord;
  myProfile: StudentPublicProfile;
  friend: { uid: string; studentId: string; displayName: string };
  existingOutgoingInvites: RoomInvitationRecord[];
}): Promise<void> {
  if (params.room.sessionStatus !== 'waiting') {
    throw new Error('Invitations can only be sent while the room is waiting.');
  }
  if (params.room.participantUids.includes(params.friend.uid)) {
    throw new Error(`${params.friend.displayName} is already in this room.`);
  }
  if (params.room.participantCount >= 4) {
    throw new Error('This room already has the maximum 4 participants.');
  }
  const duplicatePending = params.existingOutgoingInvites.some(
    (inv) =>
      inv.roomId === params.room.id &&
      inv.toUid === params.friend.uid &&
      inv.status === 'pending'
  );
  if (duplicatePending) {
    throw new Error(`An invitation is already pending for ${params.friend.displayName}.`);
  }

  const inviteId = `rinv_${params.room.id.slice(-8)}_${params.friend.uid.slice(0, 8)}_${Date.now()}`;
  try {
    await setDoc(doc(db, 'roomInvitations', inviteId), {
      id: inviteId,
      roomId: params.room.id,
      roomCode: params.room.roomCode,
      fromUid: params.myProfile.uid,
      fromStudentId: params.myProfile.studentId,
      fromName: params.myProfile.displayName.slice(0, 80),
      toUid: params.friend.uid,
      toStudentId: params.friend.studentId,
      topic: params.room.topic.slice(0, 200),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission')) {
      throw new Error(
        'Cannot invite this user. Ensure you are friends and neither user is blocked.'
      );
    }
    handleFirestoreError(error, OperationType.CREATE, `roomInvitations/${inviteId}`);
  }
}

export async function updateWaitingRoomTopic(params: {
  roomId: string;
  topicId: string;
}): Promise<void> {
  const topicItem =
    GROUP_DISCUSSION_TOPICS.find((t) => t.id === params.topicId) ??
    GROUP_DISCUSSION_TOPICS[0];
  try {
    await updateDoc(doc(db, 'rooms', params.roomId), {
      topicId: topicItem.id,
      topic: topicItem.title,
      category: topicItem.category,
      prompt: topicItem.prompt,
      guidingPoints: topicItem.angles,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${params.roomId}`);
  }
}

export async function leaveWaitingRoom(params: {
  roomId: string;
  myUid: string;
}): Promise<void> {
  const roomRef = doc(db, 'rooms', params.roomId);
  let nextHostUid: string | null = null;
  let roomCode = '';
  let nextStatus: 'waiting' | 'cancelled' = 'waiting';

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const room = mapRoomDoc(snap.id, snap.data() as Record<string, unknown>);
      roomCode = room.roomCode;
      if (room.sessionStatus !== 'waiting') {
        throw new Error('Cannot leave a session that has already started.');
      }
      if (!room.participantUids.includes(params.myUid)) {
        return;
      }

      const remainingUids = room.participantUids.filter((u) => u !== params.myUid);
      const remainingParticipants = room.participants.filter(
        (p) => p.uid !== params.myUid
      );

      if (remainingUids.length === 0) {
        nextStatus = 'cancelled';
        tx.update(roomRef, {
          participantUids: [],
          participants: [],
          participantCount: 0,
          status: 'cancelled',
          sessionStatus: 'cancelled',
          completedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const nextHostProfile =
          remainingParticipants.find((p) => p.uid === room.hostUid) ??
          remainingParticipants[0];
        nextHostUid = nextHostProfile?.uid ?? remainingUids[0];
        tx.update(roomRef, {
          participantUids: remainingUids,
          participants: remainingParticipants,
          participantCount: remainingUids.length,
          hostUid: nextHostUid,
          hostStudentId: nextHostProfile?.studentId ?? room.hostStudentId,
          hostName: nextHostProfile?.displayName ?? room.hostName,
          updatedAt: serverTimestamp(),
        });
      }
    });

    if (roomCode) {
      try {
        await updateDoc(doc(db, 'roomCodes', roomCode), {
          ...(nextHostUid ? { hostUid: nextHostUid } : {}),
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking roomCode sync
      }
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('already started')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${params.roomId}`);
  }
}

export async function cancelWaitingRoom(params: {
  roomId: string;
  roomCode: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', params.roomId), {
      status: 'cancelled',
      sessionStatus: 'cancelled',
      completedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'roomCodes', params.roomCode), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${params.roomId}`);
  }
}

export async function startGroupPreparationPhase(roomId: string): Promise<void> {
  const { serverNowMs } = await syncServerClock(true);
  const roomRef = doc(db, 'rooms', roomId);
  let roomCode = '';

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        throw new Error('Room not found.');
      }
      const room = mapRoomDoc(snap.id, snap.data() as Record<string, unknown>);
      roomCode = room.roomCode;
      if (room.sessionStatus !== 'waiting') {
        throw new Error('Preparation can only be started from a waiting room.');
      }
      if (room.participantUids.length < 3 || room.participantUids.length > 4) {
        throw new Error(
          `Group discussions require 3 or 4 participants (currently ${room.participantUids.length}).`
        );
      }

      const { minSeconds, maxSeconds } = getGroupDiscussionLimits(
        room.participantUids.length
      );
      const prepEndsAtMs = serverNowMs + GROUP_PREP_SECONDS * 1000;

      tx.update(roomRef, {
        status: 'active',
        sessionStatus: 'preparation',
        minDiscussionSeconds: minSeconds,
        maxDiscussionSeconds: maxSeconds,
        preparationStartedAtMs: serverNowMs,
        preparationEndsAtMs: prepEndsAtMs,
        updatedAt: serverTimestamp(),
      });
    });

    if (roomCode) {
      try {
        await updateDoc(doc(db, 'roomCodes', roomCode), {
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking
      }
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('require 3 or 4') ||
        error.message.includes('waiting room') ||
        error.message.includes('not found'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function advanceRoomToDiscussionPhase(roomId: string): Promise<void> {
  const { serverNowMs } = await syncServerClock(false);
  const roomRef = doc(db, 'rooms', roomId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const room = mapRoomDoc(snap.id, snap.data() as Record<string, unknown>);
      if (room.sessionStatus !== 'preparation') {
        return; // Another participant already transitioned cleanly
      }

      const anchorStartMs =
        typeof room.preparationEndsAtMs === 'number' &&
        room.preparationEndsAtMs <= serverNowMs + 1500
          ? Math.max(serverNowMs, room.preparationEndsAtMs)
          : serverNowMs;

      const { minSeconds, maxSeconds } = getGroupDiscussionLimits(
        room.participantUids.length
      );

      tx.update(roomRef, {
        status: 'active',
        sessionStatus: 'discussion',
        discussionStartedAtMs: anchorStartMs,
        minimumDiscussionEndsAtMs: anchorStartMs + minSeconds * 1000,
        maximumDiscussionEndsAtMs: anchorStartMs + maxSeconds * 1000,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Non-fatal if concurrent client beat this client by milliseconds
  }
}

export async function submitRoomSpokenResponse(params: {
  roomId: string;
  myProfile: StudentPublicProfile;
  turnNumber: number;
  transcript: string;
  durationSeconds: number;
  hasAudioEvidence: boolean;
}): Promise<void> {
  const cleanTranscript = params.transcript.trim().slice(0, 4000);
  if (!cleanTranscript) {
    throw new Error(
      'Please record your voice (with transcription) or enter your spoken response before submitting.'
    );
  }
  const responseId = `resp_${params.myProfile.uid.slice(0, 8)}_${Date.now()}`;
  const path = `rooms/${params.roomId}/responses/${responseId}`;
  try {
    await setDoc(doc(db, 'rooms', params.roomId, 'responses', responseId), {
      id: responseId,
      roomId: params.roomId,
      uid: params.myProfile.uid,
      studentId: params.myProfile.studentId,
      displayName: params.myProfile.displayName.slice(0, 80),
      avatarId: sanitizeAvatarId(params.myProfile.avatarId),
      turnNumber: Math.max(1, params.turnNumber),
      transcript: cleanTranscript,
      durationSeconds: Math.max(1, Math.min(1200, Math.round(params.durationSeconds))),
      hasAudioEvidence: Boolean(params.hasAudioEvidence),
      submittedAtISO: new Date(getAuthoritativeNowMs()).toISOString(),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

async function assessSingleParticipantEvidence(params: {
  topic: string;
  participants: GroupRoomParticipant[];
  targetParticipant: GroupRoomParticipant;
  allResponses: GroupRoomResponseRecord[];
  useFallback?: boolean;
}): Promise<{
  contributionScore: number;
  collaborativeScore: number;
  overallGroupScore: number;
  proficiencyLevel: string;
  summary: string;
  groupHighlights: string[];
  actionableTips: string[];
  source: 'gemini' | 'fallback';
}> {
  const mappedTurns = params.allResponses.map((r) => ({
    speakerName: r.displayName,
    speakerRole: r.uid === params.targetParticipant.uid ? 'you' : 'teammate',
    text: r.transcript,
  }));

  try {
    const res = await fetch('/api/group/assess', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic: params.topic,
        targetSpeakerName: params.targetParticipant.displayName,
        participants: params.participants.map((p) => ({
          id: p.studentId,
          name: p.displayName,
        })),
        turns: mappedTurns,
        useFallback: Boolean(params.useFallback),
      }),
    });

    if (!res.ok) {
      throw new Error('Assessment API error');
    }

    const data = (await res.json()) as Record<string, unknown>;
    return {
      contributionScore: Math.round(Number(data.contributionScore) || 72),
      collaborativeScore: Math.round(Number(data.collaborativeScore) || 72),
      overallGroupScore: Math.round(Number(data.overallGroupScore) || 72),
      proficiencyLevel:
        typeof data.proficiencyLevel === 'string' && data.proficiencyLevel.trim()
          ? data.proficiencyLevel.trim()
          : 'CEFR B2 · MUET Band 4',
      summary:
        typeof data.summary === 'string' && data.summary.trim()
          ? data.summary.trim()
          : 'Clear contribution during group discussion.',
      groupHighlights: Array.isArray(data.groupHighlights)
        ? data.groupHighlights.map((x) => String(x)).filter(Boolean).slice(0, 4)
        : ['Contributed relevant ideas grounded in the prompt.'],
      actionableTips: Array.isArray(data.actionableTips)
        ? data.actionableTips.map((x) => String(x)).filter(Boolean).slice(0, 4)
        : ['Reference a teammate’s argument before adding your point.'],
      source: data.source === 'fallback' || data.fallbackMode ? 'fallback' : 'gemini',
    };
  } catch {
    if (!params.useFallback) {
      return assessSingleParticipantEvidence({
        ...params,
        useFallback: true,
      });
    }
    const targetTurns = params.allResponses.filter(
      (r) => r.uid === params.targetParticipant.uid
    );
    const words = targetTurns
      .map((t) => t.transcript.trim().split(/\s+/).filter(Boolean).length)
      .reduce((a, b) => a + b, 0);
    const contributionScore = Math.min(92, Math.max(62, 62 + targetTurns.length * 5 + Math.round(words / 10)));
    const collaborativeScore = Math.min(92, Math.max(64, 64 + targetTurns.length * 4 + Math.round(params.allResponses.length * 2)));
    const overallGroupScore = Math.round((contributionScore + collaborativeScore) / 2);
    return {
      contributionScore,
      collaborativeScore,
      overallGroupScore,
      proficiencyLevel:
        overallGroupScore >= 85
          ? 'CEFR C1 · MUET Band 5'
          : overallGroupScore >= 76
            ? 'CEFR B2+ · MUET Band 4.5'
            : 'CEFR B2 · MUET Band 4',
      summary: `${params.targetParticipant.displayName} submitted ${targetTurns.length} recorded turn(s) (${words} words) during the discussion.`,
      groupHighlights: ['Delivered clear, on-topic points within the group timeframe.'],
      actionableTips: ['Continue building directly on classmates’ ideas for higher collaborative marks.'],
      source: 'fallback',
    };
  }
}

export async function completeAndAssessGroupRoom(params: {
  room: GroupRoomRecord;
  isAutoTimeout?: boolean;
}): Promise<FirestoreGroupSessionRecord> {
  const { serverNowMs } = await syncServerClock(true);
  const { room, isAutoTimeout = false } = params;

  if (!isAutoTimeout && room.minimumDiscussionEndsAtMs) {
    const remainingMinMs = room.minimumDiscussionEndsAtMs - serverNowMs;
    if (remainingMinMs > 1500) {
      const minsLeft = Math.ceil(remainingMinMs / 1000);
      throw new Error(
        `Minimum discussion duration (${Math.round(
          room.minDiscussionSeconds / 60
        )} minutes) has not been reached yet (${minsLeft}s remaining).`
      );
    }
  }

  const roomRef = doc(db, 'rooms', room.id);
  const sessionId = `gsess_${room.id}`;
  const sessionRef = doc(db, 'groupSessions', sessionId);

  // First check if session already exists (idempotency across multiple connected peers)
  const existingSessionSnap = await getDoc(sessionRef);
  if (existingSessionSnap.exists()) {
    return mapGroupSessionDoc(
      existingSessionSnap.id,
      existingSessionSnap.data() as Record<string, unknown>
    );
  }

  // Transition room status to completed atomically
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return;
    const current = mapRoomDoc(snap.id, snap.data() as Record<string, unknown>);
    if (current.sessionStatus === 'completed') return;
    if (current.sessionStatus === 'discussion') {
      tx.update(roomRef, {
        status: 'completed',
        sessionStatus: 'completed',
        completedAtMs: serverNowMs,
        updatedAt: serverTimestamp(),
      });
    }
  });

  try {
    await updateDoc(doc(db, 'roomCodes', room.roomCode), {
      status: 'completed',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking
  }

  // Load latest authoritative responses from Firestore
  const respSnap = await getDocs(collection(db, 'rooms', room.id, 'responses'));
  const allResponses = respSnap.docs
    .map((d) => mapRoomResponseDoc(d.id, d.data() as Record<string, unknown>))
    .filter((r) => r.transcript.trim().length > 0)
    .sort((a, b) => Date.parse(a.submittedAtISO) - Date.parse(b.submittedAtISO));

  const participantResults: GroupSessionParticipantResult[] = [];
  for (const participant of room.participants) {
    const ownResponses = allResponses.filter((r) => r.uid === participant.uid);
    if (ownResponses.length === 0) {
      // Strictly never fabricate scores when audio/transcript evidence is missing
      participantResults.push({
        uid: participant.uid,
        studentId: participant.studentId,
        displayName: participant.displayName,
        assessed: false,
        evidenceStatus: 'no_submission',
        evidenceType: 'none',
        turnCount: 0,
        totalDurationSeconds: 0,
        contributionScore: null,
        collaborativeScore: null,
        overallGroupScore: null,
        proficiencyLevel: null,
        summary: 'No speaking recording or transcript submitted during this session.',
        groupHighlights: [],
        actionableTips: [],
      });
      continue;
    }

    const totalDuration = ownResponses.reduce((acc, r) => acc + r.durationSeconds, 0);
    const hasAudio = ownResponses.some((r) => r.hasAudioEvidence);
    const evaluation = await assessSingleParticipantEvidence({
      topic: room.topic,
      participants: room.participants,
      targetParticipant: participant,
      allResponses,
    });

    participantResults.push({
      uid: participant.uid,
      studentId: participant.studentId,
      displayName: participant.displayName,
      assessed: true,
      evidenceStatus: 'assessed',
      evidenceType: hasAudio ? 'audio_and_transcript' : 'transcript_only',
      turnCount: ownResponses.length,
      totalDurationSeconds: totalDuration,
      contributionScore: evaluation.contributionScore,
      collaborativeScore: evaluation.collaborativeScore,
      overallGroupScore: evaluation.overallGroupScore,
      proficiencyLevel: evaluation.proficiencyLevel,
      summary: evaluation.summary,
      groupHighlights: evaluation.groupHighlights,
      actionableTips: evaluation.actionableTips,
      source: evaluation.source,
    });
  }

  const assessedResults = participantResults.filter(
    (r) => r.assessed && typeof r.overallGroupScore === 'number'
  );
  const overallGroupScore =
    assessedResults.length > 0
      ? Math.round(
          assessedResults.reduce((acc, r) => acc + (r.overallGroupScore ?? 0), 0) /
            assessedResults.length
        )
      : null;

  const discussionSeconds = room.discussionStartedAtMs
    ? Math.max(1, Math.round((serverNowMs - room.discussionStartedAtMs) / 1000))
    : 0;
  const completedAtISO = new Date(serverNowMs).toISOString();

  const assessmentSummary =
    assessedResults.length === 0
      ? 'Session completed with zero recorded speaking submissions. Scores were not generated.'
      : `Assessed ${assessedResults.length} of ${participantResults.length} participant(s) based on recorded speaking turns.`;

  try {
    await runTransaction(db, async (tx) => {
      const checkSnap = await tx.get(sessionRef);
      if (checkSnap.exists()) return;
      tx.set(sessionRef, {
        id: sessionId,
        roomId: room.id,
        roomCode: room.roomCode,
        hostUid: room.hostUid,
        participantUids: room.participantUids,
        participantResults,
        topic: room.topic.slice(0, 200),
        category: room.category,
        overallGroupScore,
        preparationSeconds: room.prepDurationSeconds,
        discussionSeconds,
        assessmentSummary,
        completedAtISO,
        createdAt: serverTimestamp(),
      });
    });
  } catch {
    // Another peer may have created the session document concurrently
  }

  const savedSnap = await getDoc(sessionRef);
  if (savedSnap.exists()) {
    return mapGroupSessionDoc(savedSnap.id, savedSnap.data() as Record<string, unknown>);
  }

  return {
    id: sessionId,
    roomId: room.id,
    roomCode: room.roomCode,
    hostUid: room.hostUid,
    participantUids: room.participantUids,
    participantResults,
    topic: room.topic,
    category: room.category,
    overallGroupScore,
    preparationSeconds: room.prepDurationSeconds,
    discussionSeconds,
    assessmentSummary,
    completedAtISO,
  };
}

/**
 * Idempotently persists the currently signed-in student's own GroupAttempt & DailyActivity
 * ONLY if they submitted real spoken/transcript evidence in the completed GroupSession.
 */
export async function persistMyGroupAttemptAndActivity(params: {
  uid: string;
  studentId: string;
  session: FirestoreGroupSessionRecord;
  responses: GroupRoomResponseRecord[];
  currentStats: StudentPrivateStats;
}): Promise<void> {
  const { uid, studentId, session, responses, currentStats } = params;
  const myResult = session.participantResults.find((r) => r.uid === uid);
  if (!myResult || !myResult.assessed || myResult.overallGroupScore === null) {
    return;
  }

  const ownTranscript = responses
    .filter((r) => r.uid === uid)
    .map((r) => r.transcript.trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, 8000);

  if (!ownTranscript) {
    return;
  }

  const attemptId = `ga_${session.id}_${uid}`;
  const attemptRef = doc(db, 'groupAttempts', attemptId);
  const dateKey = getKuchingDateKey(session.completedAtISO);
  const activityId = `${uid}_${dateKey}`;
  const activityRef = doc(db, 'dailyActivity', activityId);
  const privateRef = doc(db, 'users', uid, 'private', 'info');

  try {
    await runTransaction(db, async (tx) => {
      const existingAttempt = await tx.get(attemptRef);
      if (existingAttempt.exists()) {
        return; // Already recorded idempotently
      }

      const activitySnap = await tx.get(activityRef);
      const prevInd = activitySnap.exists()
        ? Math.max(0, Math.round(Number(activitySnap.data()?.individualCount) || 0))
        : 0;
      const prevGroup = activitySnap.exists()
        ? Math.max(0, Math.round(Number(activitySnap.data()?.groupCount) || 0))
        : 0;

      tx.set(attemptRef, {
        id: attemptId,
        uid,
        studentId,
        sessionId: session.id,
        roomId: session.roomId,
        participantUids: session.participantUids,
        topic: session.topic.slice(0, 200),
        category: session.category,
        durationSeconds: Math.max(1, myResult.totalDurationSeconds || 30),
        contributionScore: myResult.contributionScore ?? 0,
        collaborativeScore: myResult.collaborativeScore ?? 0,
        overallGroupScore: myResult.overallGroupScore ?? 0,
        proficiencyLevel: (myResult.proficiencyLevel || 'CEFR B2 · MUET Band 4').slice(0, 80),
        transcript: ownTranscript,
        summary: (myResult.summary || 'Group speaking assessment recorded.').slice(0, 1500),
        groupHighlights:
          myResult.groupHighlights.length > 0
            ? myResult.groupHighlights.slice(0, 10)
            : ['Participated actively in the group discussion.'],
        actionableTips:
          myResult.actionableTips.length > 0
            ? myResult.actionableTips.slice(0, 10)
            : ['Keep referencing teammates directly in your responses.'],
        evidenceType:
          myResult.evidenceType === 'audio_and_transcript'
            ? 'audio_and_transcript'
            : 'transcript_only',
        source: myResult.source === 'fallback' ? 'fallback' : 'gemini',
        dateISO: session.completedAtISO,
        createdAt: serverTimestamp(),
      });

      if (activitySnap.exists()) {
        tx.update(activityRef, {
          individualCount: prevInd,
          groupCount: prevGroup + 1,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(activityRef, {
          id: activityId,
          uid,
          studentId,
          dateKey,
          timezone: 'Asia/Kuching',
          individualCount: 0,
          groupCount: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(privateRef, {
        stats: {
          ...currentStats,
          totalGroupSessions: currentStats.totalGroupSessions + 1,
          lastPracticeDateKuching: dateKey,
        },
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `groupAttempts/${attemptId}`);
  }
}
