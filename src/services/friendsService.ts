import {
  collection,
  deleteDoc,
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
import {
  AvailabilityStatus,
  AvatarId,
  BlockRecord,
  EncouragementMessageRecord,
  FriendRequestRecord,
  FriendRequestStatus,
  FriendshipParticipantInfo,
  FriendshipRecord,
  RoomInvitationRecord,
  StudentPublicProfile,
} from '../types';
import { sanitizeAvailability, sanitizeAvatarId } from './profileService';

export function normalizeStudentIdInput(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidStudentIdSyntax(studentId: string): boolean {
  return /^SB-[A-Z0-9]{4,18}$/.test(studentId);
}

export function getPairId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}_${uidB}` : `${uidB}_${uidA}`;
}

export function getBlockId(blockerUid: string, blockedUid: string): string {
  return `${blockerUid}_${blockedUid}`;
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

function logListenerFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string
): string {
  const rawMsg = error instanceof Error ? error.message : String(error);
  const errInfo = {
    error: rawMsg,
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  if (rawMsg.toLowerCase().includes('permission')) {
    return 'Permission denied while syncing social data. Ensure Firestore security rules are deployed.';
  }
  return 'Unable to sync social updates right now. Please check your connection.';
}

function translateMutationError(error: unknown, fallbackMessage: string): Error {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.toLowerCase().includes('permission')) {
    return new Error(fallbackMessage);
  }
  return error instanceof Error ? error : new Error(fallbackMessage);
}

function mapFriendRequestDoc(
  id: string,
  data: Record<string, unknown>
): FriendRequestRecord {
  const statusRaw = String(data.status || 'pending');
  const status: FriendRequestStatus =
    statusRaw === 'accepted' ||
    statusRaw === 'declined' ||
    statusRaw === 'cancelled'
      ? statusRaw
      : 'pending';

  return {
    id,
    fromUid: String(data.fromUid || ''),
    fromStudentId: String(data.fromStudentId || ''),
    fromName: String(data.fromName || 'Student'),
    fromAvatarId: sanitizeAvatarId(data.fromAvatarId),
    toUid: String(data.toUid || ''),
    toStudentId: String(data.toStudentId || ''),
    toName: String(data.toName || 'Student'),
    toAvatarId: sanitizeAvatarId(data.toAvatarId),
    status,
    createdAtISO: toISO(data.createdAt),
    updatedAtISO: toISO(data.updatedAt),
  };
}

function mapFriendshipDoc(
  id: string,
  data: Record<string, unknown>
): FriendshipRecord {
  const users = Array.isArray(data.users)
    ? data.users.map((u) => String(u)).filter(Boolean)
    : [];
  const rawProfiles = (data.participantProfiles ?? {}) as Record<
    string,
    Record<string, unknown>
  >;
  const participantProfiles: Record<string, FriendshipParticipantInfo> = {};

  for (const uid of users) {
    const p = rawProfiles[uid] ?? {};
    participantProfiles[uid] = {
      uid: String(p.uid || uid),
      studentId: String(p.studentId || 'SB-UNKNOWN'),
      displayName: String(p.displayName || 'SpeakBuddy Student'),
      avatarId: sanitizeAvatarId(p.avatarId),
      availability: p.availability
        ? sanitizeAvailability(p.availability)
        : 'online',
    };
  }

  return {
    id,
    users,
    participantProfiles,
    createdAtISO: toISO(data.createdAt),
  };
}

function mapBlockDoc(id: string, data: Record<string, unknown>): BlockRecord {
  return {
    id,
    blockerUid: String(data.blockerUid || ''),
    blockedUid: String(data.blockedUid || ''),
    blockedStudentId: String(data.blockedStudentId || ''),
    blockedName: String(data.blockedName || 'Student'),
    createdAtISO: toISO(data.createdAt),
  };
}

function mapEncouragementDoc(
  id: string,
  data: Record<string, unknown>
): EncouragementMessageRecord {
  const rawType = String(data.type || 'encouragement');
  const type: EncouragementMessageRecord['type'] =
    rawType === 'practice_invite' || rawType === 'reaction'
      ? rawType
      : 'encouragement';

  return {
    id,
    fromUid: String(data.fromUid || ''),
    fromStudentId: String(data.fromStudentId || ''),
    fromName: String(data.fromName || 'Friend'),
    fromAvatarId: sanitizeAvatarId(data.fromAvatarId),
    toUid: String(data.toUid || ''),
    toStudentId: String(data.toStudentId || ''),
    type,
    emoji: String(data.emoji || '✨'),
    text: String(data.text || ''),
    read: Boolean(data.read),
    createdAtISO: toISO(data.createdAt),
  };
}

function mapRoomInvitationDoc(
  id: string,
  data: Record<string, unknown>
): RoomInvitationRecord {
  const rawStatus = String(data.status || 'pending');
  const status: RoomInvitationRecord['status'] =
    rawStatus === 'accepted' ||
    rawStatus === 'declined' ||
    rawStatus === 'cancelled'
      ? rawStatus
      : 'pending';
  return {
    id,
    roomId: String(data.roomId || ''),
    roomCode: String(data.roomCode || ''),
    fromUid: String(data.fromUid || ''),
    fromStudentId: String(data.fromStudentId || ''),
    fromName: String(data.fromName || 'Friend'),
    toUid: String(data.toUid || ''),
    toStudentId: String(data.toStudentId || ''),
    topic: String(data.topic || 'Group Speaking Room'),
    status,
    createdAtISO: toISO(data.createdAt),
    updatedAtISO: toISO(data.updatedAt),
  };
}

export interface SocialStateCallbacks {
  onIncomingRequests: (list: FriendRequestRecord[]) => void;
  onOutgoingRequests: (list: FriendRequestRecord[]) => void;
  onFriendships: (list: FriendshipRecord[]) => void;
  onBlocks: (list: BlockRecord[]) => void;
  onIncomingEncouragements: (list: EncouragementMessageRecord[]) => void;
  onSentEncouragements: (list: EncouragementMessageRecord[]) => void;
  onRoomInvitations: (list: RoomInvitationRecord[]) => void;
  onError?: (message: string) => void;
}

export function subscribeToSocialState(
  uid: string,
  callbacks: SocialStateCallbacks
): () => void {
  const unsubs: Array<() => void> = [];

  const handleErr = (err: unknown, path: string) => {
    const friendly = logListenerFirestoreError(err, OperationType.LIST, path);
    callbacks.onError?.(friendly);
  };

  unsubs.push(
    onSnapshot(
      query(collection(db, 'friendRequests'), where('toUid', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) =>
            mapFriendRequestDoc(d.id, d.data() as Record<string, unknown>)
          )
          .sort((a, b) => Date.parse(b.updatedAtISO) - Date.parse(a.updatedAtISO));
        callbacks.onIncomingRequests(list);
      },
      (err) => handleErr(err, 'friendRequests(toUid)')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'friendRequests'), where('fromUid', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) =>
            mapFriendRequestDoc(d.id, d.data() as Record<string, unknown>)
          )
          .sort((a, b) => Date.parse(b.updatedAtISO) - Date.parse(a.updatedAtISO));
        callbacks.onOutgoingRequests(list);
      },
      (err) => handleErr(err, 'friendRequests(fromUid)')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'friendships'), where('users', 'array-contains', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => mapFriendshipDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => Date.parse(b.createdAtISO) - Date.parse(a.createdAtISO));
        callbacks.onFriendships(list);
      },
      (err) => handleErr(err, 'friendships')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'blocks'), where('blockerUid', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => mapBlockDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => Date.parse(b.createdAtISO) - Date.parse(a.createdAtISO));
        callbacks.onBlocks(list);
      },
      (err) => handleErr(err, 'blocks')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'encouragementMessages'), where('toUid', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) =>
            mapEncouragementDoc(d.id, d.data() as Record<string, unknown>)
          )
          .sort((a, b) => Date.parse(b.createdAtISO) - Date.parse(a.createdAtISO));
        callbacks.onIncomingEncouragements(list);
      },
      (err) => handleErr(err, 'encouragementMessages(toUid)')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'encouragementMessages'), where('fromUid', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) =>
            mapEncouragementDoc(d.id, d.data() as Record<string, unknown>)
          )
          .sort((a, b) => Date.parse(b.createdAtISO) - Date.parse(a.createdAtISO));
        callbacks.onSentEncouragements(list);
      },
      (err) => handleErr(err, 'encouragementMessages(fromUid)')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'roomInvitations'), where('toUid', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) =>
            mapRoomInvitationDoc(d.id, d.data() as Record<string, unknown>)
          )
          .sort((a, b) => Date.parse(b.createdAtISO) - Date.parse(a.createdAtISO));
        callbacks.onRoomInvitations(list);
      },
      (err) => handleErr(err, 'roomInvitations')
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

export type StudentSearchRelation =
  | 'none'
  | 'friend'
  | 'outgoing_pending'
  | 'incoming_pending'
  | 'blocked_by_me';

export interface StudentSearchResult {
  found: boolean;
  profile?: StudentPublicProfile;
  relation?: StudentSearchRelation;
  pendingRequestId?: string;
}

/**
 * Exact Student ID lookup using `studentIds/{studentId}`.
 * Never queries by email and never returns email addresses.
 */
export async function searchStudentByExactId(params: {
  studentIdInput: string;
  myUid: string;
  friendships: FriendshipRecord[];
  incomingRequests: FriendRequestRecord[];
  outgoingRequests: FriendRequestRecord[];
  blocks: BlockRecord[];
}): Promise<StudentSearchResult> {
  const normalized = normalizeStudentIdInput(params.studentIdInput);
  if (!isValidStudentIdSyntax(normalized)) {
    throw new Error('Enter a valid Student ID (e.g. SB-XXXXXX).');
  }

  let snap;
  try {
    snap = await getDoc(doc(db, 'studentIds', normalized));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `studentIds/${normalized}`);
  }

  if (!snap.exists()) {
    return { found: false };
  }

  const data = snap.data() as Record<string, unknown>;
  const targetUid = String(data.uid || '');
  if (!targetUid) {
    return { found: false };
  }

  if (targetUid === params.myUid) {
    throw new Error('This is your own Student ID. Enter a classmate’s Student ID instead.');
  }

  const profile: StudentPublicProfile = {
    uid: targetUid,
    studentId: String(data.studentId || normalized),
    displayName: String(data.displayName || 'SpeakBuddy Student'),
    avatarId: sanitizeAvatarId(data.avatarId),
    availability: sanitizeAvailability(data.availability),
    role: 'student',
  };

  if (params.blocks.some((b) => b.blockedUid === targetUid)) {
    return { found: true, profile, relation: 'blocked_by_me' };
  }
  if (params.friendships.some((f) => f.users.includes(targetUid))) {
    return { found: true, profile, relation: 'friend' };
  }
  const incomingPending = params.incomingRequests.find(
    (r) => r.fromUid === targetUid && r.status === 'pending'
  );
  if (incomingPending) {
    return {
      found: true,
      profile,
      relation: 'incoming_pending',
      pendingRequestId: incomingPending.id,
    };
  }
  const outgoingPending = params.outgoingRequests.find(
    (r) => r.toUid === targetUid && r.status === 'pending'
  );
  if (outgoingPending) {
    return {
      found: true,
      profile,
      relation: 'outgoing_pending',
      pendingRequestId: outgoingPending.id,
    };
  }

  return { found: true, profile, relation: 'none' };
}

export async function fetchFriendPublicProfile(
  friendUid: string
): Promise<StudentPublicProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', friendUid));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      uid: String(data.uid || friendUid),
      studentId: String(data.studentId || ''),
      displayName: String(data.displayName || 'SpeakBuddy Student'),
      avatarId: sanitizeAvatarId(data.avatarId),
      availability: sanitizeAvailability(data.availability),
      role: data.role === 'teacher' ? 'teacher' : 'student',
      createdAtISO: data.createdAt ? toISO(data.createdAt) : undefined,
      updatedAtISO: data.updatedAt ? toISO(data.updatedAt) : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${friendUid}`);
  }
}

export async function sendFriendRequest(params: {
  myProfile: StudentPublicProfile;
  targetProfile: StudentPublicProfile;
  existingIncoming?: FriendRequestRecord[];
  existingOutgoing?: FriendRequestRecord[];
}): Promise<'sent' | 'accepted_mutual'> {
  const { myProfile, targetProfile } = params;

  if (myProfile.uid === targetProfile.uid) {
    throw new Error('You cannot send a friend request to yourself.');
  }

  const alreadyOutgoing = (params.existingOutgoing ?? []).some(
    (r) => r.toUid === targetProfile.uid && r.status === 'pending'
  );
  if (alreadyOutgoing) {
    throw new Error('You already have a pending friend request to this student.');
  }

  const reversePending = (params.existingIncoming ?? []).find(
    (r) => r.fromUid === targetProfile.uid && r.status === 'pending'
  );
  if (reversePending) {
    await acceptFriendRequest(reversePending.id, myProfile);
    return 'accepted_mutual';
  }

  const requestId = `fr_${myProfile.uid.slice(0, 10)}_${targetProfile.uid.slice(0, 10)}_${Date.now()}`;
  const reqRef = doc(db, 'friendRequests', requestId);

  try {
    const myBlockSnap = await getDoc(
      doc(db, 'blocks', getBlockId(myProfile.uid, targetProfile.uid))
    );
    if (myBlockSnap.exists()) {
      throw new Error('Unblock this student before sending a friend request.');
    }

    const pairSnap = await getDoc(
      doc(db, 'friendships', getPairId(myProfile.uid, targetProfile.uid))
    );
    if (pairSnap.exists()) {
      throw new Error('You are already friends with this student.');
    }

    await setDoc(reqRef, {
      id: requestId,
      fromUid: myProfile.uid,
      fromStudentId: myProfile.studentId,
      fromName: myProfile.displayName.slice(0, 80),
      fromAvatarId: sanitizeAvatarId(myProfile.avatarId),
      toUid: targetProfile.uid,
      toStudentId: targetProfile.studentId,
      toName: targetProfile.displayName.slice(0, 80),
      toAvatarId: sanitizeAvatarId(targetProfile.avatarId),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return 'sent';
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Unblock') ||
        error.message.includes('already friends') ||
        error.message.includes('already have'))
    ) {
      throw error;
    }
    try {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `friendRequests/${requestId}`
      );
    } catch (wrapped) {
      throw translateMutationError(
        wrapped,
        'Unable to send friend request. This student may have blocked requests or is unavailable.'
      );
    }
  }
}

export async function acceptFriendRequest(
  requestId: string,
  myProfile: StudentPublicProfile
): Promise<void> {
  const reqRef = doc(db, 'friendRequests', requestId);

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('Friend request no longer exists.');
      }
      const reqData = reqSnap.data() as Record<string, unknown>;
      if (reqData.toUid !== myProfile.uid) {
        throw new Error('Only the recipient can accept this friend request.');
      }
      if (reqData.status !== 'pending') {
        throw new Error('This friend request has already been resolved.');
      }

      const fromUid = String(reqData.fromUid);
      const pairId = getPairId(myProfile.uid, fromUid);
      const users =
        myProfile.uid < fromUid
          ? [myProfile.uid, fromUid]
          : [fromUid, myProfile.uid];

      const fromUserSnap = await tx.get(doc(db, 'users', fromUid));
      const fromData = fromUserSnap.exists()
        ? (fromUserSnap.data() as Record<string, unknown>)
        : {};

      const friendInfo: FriendshipParticipantInfo = {
        uid: fromUid,
        studentId: String(fromData.studentId || reqData.fromStudentId || 'SB-UNKNOWN'),
        displayName: String(fromData.displayName || reqData.fromName || 'Student').slice(0, 80),
        avatarId: sanitizeAvatarId(fromData.avatarId ?? reqData.fromAvatarId),
        availability: sanitizeAvailability(fromData.availability),
      };

      const myInfo: FriendshipParticipantInfo = {
        uid: myProfile.uid,
        studentId: myProfile.studentId,
        displayName: myProfile.displayName.slice(0, 80),
        avatarId: sanitizeAvatarId(myProfile.avatarId),
        availability: sanitizeAvailability(myProfile.availability),
      };

      tx.update(reqRef, {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'friendships', pairId), {
        id: pairId,
        sourceRequestId: requestId,
        users,
        participantProfiles: {
          [myProfile.uid]: myInfo,
          [fromUid]: friendInfo,
        },
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('no longer exists') ||
        error.message.includes('already been resolved') ||
        error.message.includes('Only the recipient'))
    ) {
      throw error;
    }
    try {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `friendRequests/${requestId}`
      );
    } catch (wrapped) {
      throw translateMutationError(
        wrapped,
        'Could not accept friend request. Ensure neither user has blocked the other.'
      );
    }
  }
}

export async function declineFriendRequest(requestId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'friendRequests', requestId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `friendRequests/${requestId}`
    );
  }
}

export async function cancelFriendRequest(requestId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'friendRequests', requestId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `friendRequests/${requestId}`
    );
  }
}

export async function removeFriend(myUid: string, friendUid: string): Promise<void> {
  const pairId = getPairId(myUid, friendUid);
  try {
    await deleteDoc(doc(db, 'friendships', pairId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `friendships/${pairId}`);
  }
}

export async function blockStudent(params: {
  myUid: string;
  target: { uid: string; studentId: string; displayName: string };
}): Promise<void> {
  const { myUid, target } = params;
  if (myUid === target.uid) {
    throw new Error('You cannot block yourself.');
  }

  const blockId = getBlockId(myUid, target.uid);
  const pairId = getPairId(myUid, target.uid);

  try {
    const [incomingSnap, outgoingSnap] = await Promise.all([
      getDocs(query(collection(db, 'friendRequests'), where('toUid', '==', myUid))),
      getDocs(query(collection(db, 'friendRequests'), where('fromUid', '==', myUid))),
    ]);

    const pendingIncomingIds = incomingSnap.docs
      .filter((d) => d.data()?.fromUid === target.uid && d.data()?.status === 'pending')
      .map((d) => d.id);
    const pendingOutgoingIds = outgoingSnap.docs
      .filter((d) => d.data()?.toUid === target.uid && d.data()?.status === 'pending')
      .map((d) => d.id);

    await runTransaction(db, async (tx) => {
      const friendshipRef = doc(db, 'friendships', pairId);
      const friendshipSnap = await tx.get(friendshipRef);

      for (const reqId of pendingIncomingIds) {
        tx.update(doc(db, 'friendRequests', reqId), {
          status: 'declined',
          updatedAt: serverTimestamp(),
        });
      }
      for (const reqId of pendingOutgoingIds) {
        tx.update(doc(db, 'friendRequests', reqId), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
      }

      if (friendshipSnap.exists()) {
        tx.delete(friendshipRef);
      }

      tx.set(doc(db, 'blocks', blockId), {
        id: blockId,
        blockerUid: myUid,
        blockedUid: target.uid,
        blockedStudentId: target.studentId,
        blockedName: target.displayName.slice(0, 80),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `blocks/${blockId}`);
  }
}

export async function unblockStudent(
  myUid: string,
  blockedUid: string
): Promise<void> {
  const blockId = getBlockId(myUid, blockedUid);
  try {
    await deleteDoc(doc(db, 'blocks', blockId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `blocks/${blockId}`);
  }
}

export async function reportStudent(params: {
  myUid: string;
  targetUid: string;
  targetStudentId: string;
  reason: string;
  details: string;
}): Promise<void> {
  const cleanReason = params.reason.trim().slice(0, 100);
  const cleanDetails = params.details.trim().slice(0, 1000);
  if (cleanReason.length < 2) {
    throw new Error('Please select or enter a reason for this report.');
  }
  if (params.myUid === params.targetUid) {
    throw new Error('You cannot report yourself.');
  }

  const reportId = `rep_${params.myUid.slice(0, 10)}_${Date.now()}`;
  try {
    await setDoc(doc(db, 'reports', reportId), {
      id: reportId,
      reporterUid: params.myUid,
      reportedUid: params.targetUid,
      reportedStudentId: params.targetStudentId,
      reason: cleanReason,
      details: cleanDetails,
      status: 'submitted',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${reportId}`);
  }
}

export async function sendEncouragementOrPracticeInvite(params: {
  myProfile: StudentPublicProfile;
  friend: { uid: string; studentId: string; displayName: string };
  type: 'encouragement' | 'practice_invite' | 'reaction';
  emoji: string;
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 300);
  const cleanEmoji = (params.emoji || '✨').trim().slice(0, 16) || '✨';
  if (!cleanText) {
    throw new Error('Please enter a message before sending.');
  }
  if (params.myProfile.uid === params.friend.uid) {
    throw new Error('You cannot send an encouragement message to yourself.');
  }

  const messageId = `enc_${params.myProfile.uid.slice(0, 10)}_${Date.now()}`;
  try {
    await setDoc(doc(db, 'encouragementMessages', messageId), {
      id: messageId,
      fromUid: params.myProfile.uid,
      fromStudentId: params.myProfile.studentId,
      fromName: params.myProfile.displayName.slice(0, 80),
      fromAvatarId: sanitizeAvatarId(params.myProfile.avatarId),
      toUid: params.friend.uid,
      toStudentId: params.friend.studentId,
      type: params.type,
      emoji: cleanEmoji,
      text: cleanText,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    try {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `encouragementMessages/${messageId}`
      );
    } catch (wrapped) {
      throw translateMutationError(
        wrapped,
        'Unable to send message. Ensure you are connected as friends and neither user is blocked.'
      );
    }
  }
}

export async function markEncouragementRead(messageId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'encouragementMessages', messageId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `encouragementMessages/${messageId}`
    );
  }
}

export async function respondToRoomInvitation(
  inviteId: string,
  status: 'accepted' | 'declined'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'roomInvitations', inviteId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `roomInvitations/${inviteId}`
    );
  }
}

export function extractFriendInfo(
  friendship: FriendshipRecord,
  myUid: string
): {
  uid: string;
  studentId: string;
  displayName: string;
  avatarId: AvatarId;
  availability: AvailabilityStatus;
} | null {
  const friendUid = friendship.users.find((u) => u !== myUid);
  if (!friendUid) return null;
  const info = friendship.participantProfiles[friendUid];
  if (!info) {
    return {
      uid: friendUid,
      studentId: 'SB-UNKNOWN',
      displayName: 'SpeakBuddy Student',
      avatarId: 'navy-owl',
      availability: 'online',
    };
  }
  return {
    uid: info.uid || friendUid,
    studentId: info.studentId,
    displayName: info.displayName,
    avatarId: sanitizeAvatarId(info.avatarId),
    availability: sanitizeAvailability(info.availability),
  };
}
