import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  History,
  Info,
  Loader2,
  LogOut,
  Mail,
  Mic,
  Pause,
  Play,
  Plus,
  Send,
  ShieldCheck,
  Shuffle,
  Square,
  UserPlus,
  Users,
  UsersRound,
  Volume2,
  X,
} from 'lucide-react';
import { GROUP_DISCUSSION_TOPICS } from '../data/demoData';
import {
  AppView,
  BlockRecord,
  FirestoreGroupSessionRecord,
  FriendshipRecord,
  GroupAttemptRecord,
  GroupRoomRecord,
  GroupRoomResponseRecord,
  RoomInvitationRecord,
  StudentPrivateStats,
  StudentPublicProfile,
  UserSession,
} from '../types';
import { AvatarBadge } from './AvatarBadge';
import { extractFriendInfo } from '../services/friendsService';
import {
  acceptRoomInvitationAndJoin,
  advanceRoomToDiscussionPhase,
  cancelOutgoingRoomInvitation,
  cancelWaitingRoom,
  completeAndAssessGroupRoom,
  createGroupRoom,
  declineRoomInvitation,
  joinGroupRoomByCode,
  leaveWaitingRoom,
  persistMyGroupAttemptAndActivity,
  sendRoomInvitationToFriend,
  startGroupPreparationPhase,
  submitRoomSpokenResponse,
  subscribeToActiveRoom,
  updateWaitingRoomTopic,
} from '../services/groupRoomService';
import {
  computeElapsedSeconds,
  computeRemainingSeconds,
  getAuthoritativeNowMs,
  getGroupDiscussionLimits,
  syncServerClock,
} from '../utils/serverClock';
import { formatDuration, formatShortDate } from '../utils/storage';

interface LiveGroupRoomsPanelProps {
  session: UserSession;
  myPublicProfile: StudentPublicProfile | null;
  friendships: FriendshipRecord[];
  blocks: BlockRecord[];
  incomingRoomInvitations: RoomInvitationRecord[];
  outgoingRoomInvites: RoomInvitationRecord[];
  rooms: GroupRoomRecord[];
  firestoreGroupSessions: FirestoreGroupSessionRecord[];
  firestoreGroupAttempts: GroupAttemptRecord[];
  userStats: StudentPrivateStats;
  initialRoomIdToOpen?: string | null;
  onClearInitialRoomId?: () => void;
  onNavigate?: (view: AppView) => void;
}

type LobbyTab = 'create' | 'join' | 'invitations' | 'history';
type RecorderStatus = 'idle' | 'recording' | 'paused' | 'stopped';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        resolve(base64);
      };
      reader.onerror = () => reject(new Error('Failed to encode audio recording.'));
      reader.readAsDataURL(blob);
    } catch {
      reject(new Error('Failed to read audio recording.'));
    }
  });
}

export const LiveGroupRoomsPanel: React.FC<LiveGroupRoomsPanelProps> = ({
  session,
  myPublicProfile,
  friendships,
  blocks,
  incomingRoomInvitations,
  outgoingRoomInvites,
  rooms,
  firestoreGroupSessions,
  firestoreGroupAttempts,
  userStats,
  initialRoomIdToOpen,
  onClearInitialRoomId,
  onNavigate,
}) => {
  const myUid = session.uid ?? '';
  const effectiveProfile: StudentPublicProfile = useMemo(
    () =>
      myPublicProfile ?? {
        uid: myUid,
        studentId: session.id,
        displayName: session.name,
        avatarId: session.avatarId ?? 'navy-owl',
        availability: session.availability ?? 'online',
        role: session.role,
      },
    [myPublicProfile, myUid, session]
  );

  const [lobbyTab, setLobbyTab] = useState<LobbyTab>('create');
  const [selectedTopicId, setSelectedTopicId] = useState<string>(GROUP_DISCUSSION_TOPICS[0].id);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Active room subscription state
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<GroupRoomRecord | null>(null);
  const [roomResponses, setRoomResponses] = useState<GroupRoomResponseRecord[]>([]);
  const [roomSyncError, setRoomSyncError] = useState<string | null>(null);

  // Authoritative synced timer state (1 tick/sec or 250ms)
  const [nowMs, setNowMs] = useState<number>(() => getAuthoritativeNowMs());
  const [prepNotes, setPrepNotes] = useState('');
  const autoAdvanceLockRef = useRef<string | null>(null);
  const autoCompleteLockRef = useRef<string | null>(null);
  const persistedAttemptSessionsRef = useRef<Set<string>>(new Set());

  // Turn audio recorder & transcript state (Recorded Practice Workflow)
  const [recorderStatus, setRecorderStatus] = useState<RecorderStatus>('idle');
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [turnTranscript, setTurnTranscript] = useState('');
  const [transcribing, setTranscribing] = useState(false);
  const [submittingTurn, setSubmittingTurn] = useState(false);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [levelBars, setLevelBars] = useState<number[]>(new Array(14).fill(16));

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);

  // Completed session modal inspection
  const [inspectedGroupSession, setInspectedGroupSession] =
    useState<FirestoreGroupSessionRecord | null>(null);

  const pendingIncomingInvites = useMemo(
    () => incomingRoomInvitations.filter((inv) => inv.status === 'pending'),
    [incomingRoomInvitations]
  );

  const activeJoinableRooms = useMemo(
    () =>
      rooms.filter(
        (r) =>
          r.sessionStatus === 'waiting' ||
          r.sessionStatus === 'preparation' ||
          r.sessionStatus === 'discussion'
      ),
    [rooms]
  );

  const blockedUidSet = useMemo(() => {
    const s = new Set<string>();
    blocks.forEach((b) => {
      s.add(b.blockedUid);
      s.add(b.blockerUid);
    });
    return s;
  }, [blocks]);

  const invitableFriends = useMemo(() => {
    return friendships
      .map((f) => extractFriendInfo(f, myUid))
      .filter((f): f is NonNullable<typeof f> => Boolean(f && !blockedUidSet.has(f.uid)));
  }, [friendships, myUid, blockedUidSet]);

  const selectedTopic = useMemo(
    () =>
      GROUP_DISCUSSION_TOPICS.find((t) => t.id === selectedTopicId) ??
      GROUP_DISCUSSION_TOPICS[0],
    [selectedTopicId]
  );

  const matchedCompletedSession = useMemo(() => {
    if (!activeRoom) return null;
    return (
      firestoreGroupSessions.find(
        (s) => s.roomId === activeRoom.id || s.id === `gsess_${activeRoom.id}`
      ) ?? null
    );
  }, [activeRoom, firestoreGroupSessions]);

  const showToast = (msg: string) => {
    setBannerError(null);
    setBannerSuccess(msg);
    window.setTimeout(() => setBannerSuccess(null), 3500);
  };

  // Sync server clock on mount
  useEffect(() => {
    void syncServerClock(true).then(() => setNowMs(getAuthoritativeNowMs()));
  }, []);

  // Open room when navigated from Friends or Home invite accept
  useEffect(() => {
    if (initialRoomIdToOpen) {
      setActiveRoomId(initialRoomIdToOpen);
      onClearInitialRoomId?.();
    }
  }, [initialRoomIdToOpen, onClearInitialRoomId]);

  // Subscribe to selected active room + responses
  useEffect(() => {
    if (!activeRoomId) {
      setActiveRoom(null);
      setRoomResponses([]);
      setRoomSyncError(null);
      return;
    }

    autoAdvanceLockRef.current = null;
    autoCompleteLockRef.current = null;
    void syncServerClock(true);

    const unsub = subscribeToActiveRoom(activeRoomId, {
      onRoom: (room) => setActiveRoom(room),
      onResponses: (resps) => setRoomResponses(resps),
      onError: (msg) => setRoomSyncError(msg),
    });

    return () => {
      unsub();
    };
  }, [activeRoomId]);

  // High-accuracy clock tick during preparation / discussion phases
  useEffect(() => {
    if (
      !activeRoom ||
      (activeRoom.sessionStatus !== 'preparation' &&
        activeRoom.sessionStatus !== 'discussion')
    ) {
      return;
    }

    setNowMs(getAuthoritativeNowMs());
    const tickId = window.setInterval(() => {
      const current = getAuthoritativeNowMs();
      setNowMs(current);

      if (
        activeRoom.sessionStatus === 'preparation' &&
        activeRoom.preparationEndsAtMs &&
        computeRemainingSeconds(activeRoom.preparationEndsAtMs, current) <= 0 &&
        autoAdvanceLockRef.current !== activeRoom.id
      ) {
        autoAdvanceLockRef.current = activeRoom.id;
        void advanceRoomToDiscussionPhase(activeRoom.id);
      }

      if (
        activeRoom.sessionStatus === 'discussion' &&
        activeRoom.maximumDiscussionEndsAtMs &&
        computeRemainingSeconds(activeRoom.maximumDiscussionEndsAtMs, current) <= 0 &&
        autoCompleteLockRef.current !== activeRoom.id
      ) {
        autoCompleteLockRef.current = activeRoom.id;
        void completeAndAssessGroupRoom({ room: activeRoom, isAutoTimeout: true }).catch(
          (err) => {
            setBannerError(
              err instanceof Error
                ? err.message
                : 'Could not finalize timed-out group session.'
            );
          }
        );
      }
    }, 250);

    return () => window.clearInterval(tickId);
  }, [activeRoom]);

  // Idempotently persist my GroupAttempt & DailyActivity when completed session arrives
  useEffect(() => {
    if (
      !activeRoom ||
      activeRoom.sessionStatus !== 'completed' ||
      !matchedCompletedSession ||
      !myUid
    ) {
      return;
    }
    if (persistedAttemptSessionsRef.current.has(matchedCompletedSession.id)) {
      return;
    }
    const alreadyInList = firestoreGroupAttempts.some(
      (ga) => ga.sessionId === matchedCompletedSession.id
    );
    if (alreadyInList) {
      persistedAttemptSessionsRef.current.add(matchedCompletedSession.id);
      return;
    }

    persistedAttemptSessionsRef.current.add(matchedCompletedSession.id);
    void persistMyGroupAttemptAndActivity({
      uid: myUid,
      studentId: session.id,
      session: matchedCompletedSession,
      responses: roomResponses,
      currentStats: userStats,
    }).catch(() => {
      // Logged in groupRoomService
    });
  }, [
    activeRoom,
    matchedCompletedSession,
    myUid,
    session.id,
    roomResponses,
    firestoreGroupAttempts,
    userStats,
  ]);

  // Audio recording timer & cleanup
  useEffect(() => {
    if (recorderStatus !== 'recording') return;
    const id = window.setInterval(() => {
      setRecordSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [recorderStatus]);

  useEffect(() => {
    return () => {
      cleanupAudioResources();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cleanupAudioResources = () => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close().catch(() => {});
      } catch {
        // ignore
      }
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
      streamRef.current = null;
    }
    setLevelBars(new Array(14).fill(16));
  };

  const startVisualizer = (stream: MediaStream) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const loop = () => {
        try {
          analyser.getByteFrequencyData(data);
          setLevelBars(
            Array.from({ length: 14 }, (_, idx) => {
              const val = data[idx % data.length] ?? 0;
              return Math.max(14, Math.min(100, Math.round((val / 255) * 100)));
            })
          );
          animFrameRef.current = requestAnimationFrame(loop);
        } catch {
          // stop loop
        }
      };
      loop();
    } catch {
      // optional
    }
  };

  const transcribeGroupTurnAudio = async (blob: Blob) => {
    if (transcribing || blob.size <= 800) return;
    setTranscribing(true);
    setMicNotice(null);
    try {
      const audioBase64 = await blobToBase64(blob);
      const res = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          audioMimeType: blob.type || 'audio/webm',
        }),
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok || typeof data.transcript !== 'string') {
        setMicNotice(
          typeof data.error === 'string'
            ? data.error
            : 'Audio transcription unavailable. You can type or edit your spoken turn below.'
        );
        return;
      }
      const next = data.transcript.trim();
      if (next) {
        setTurnTranscript((prev) => (prev.trim() ? `${prev.trim()} ${next}` : next));
      }
    } catch {
      setMicNotice(
        'Could not reach Gemini transcription right now. Please type or edit your spoken turn below.'
      );
    } finally {
      setTranscribing(false);
    }
  };

  const handleStartTurnRecording = async () => {
    if (submittingTurn) return;
    setMicNotice(null);
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setAudioBlob(null);
    audioChunksRef.current = [];
    setRecordSeconds(0);

    try {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function' ||
        typeof MediaRecorder === 'undefined'
      ) {
        setMicNotice(
          'Browser microphone recording is unsupported here. Type your spoken response directly in the transcript box.'
        );
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      let preferredMime = '';
      try {
        if (MediaRecorder.isTypeSupported('audio/webm')) preferredMime = 'audio/webm';
        else if (MediaRecorder.isTypeSupported('audio/mp4')) preferredMime = 'audio/mp4';
      } catch {
        preferredMime = '';
      }

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          audioChunksRef.current.push(evt.data);
        }
      };

      recorder.onstop = () => {
        try {
          const mime = recorder.mimeType || 'audio/webm';
          const blob = new Blob(audioChunksRef.current, { type: mime });
          if (blob.size > 0) {
            setAudioBlob(blob);
            setAudioUrl(URL.createObjectURL(blob));
            if (blob.size > 800) {
              void transcribeGroupTurnAudio(blob);
            }
          }
        } catch {
          setMicNotice('Recording ended; you can edit your spoken transcript below.');
        } finally {
          cleanupAudioResources();
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecorderStatus('recording');
      startVisualizer(stream);
    } catch {
      setMicNotice(
        'Microphone access was denied or unavailable. Type your spoken contribution directly below.'
      );
      setRecorderStatus('idle');
    }
  };

  const handlePauseResumeTurnRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    try {
      if (recorderStatus === 'recording' && rec.state === 'recording') {
        rec.pause();
        setRecorderStatus('paused');
      } else if (recorderStatus === 'paused' && rec.state === 'paused') {
        rec.resume();
        setRecorderStatus('recording');
      }
    } catch {
      // ignore
    }
  };

  const handleStopTurnRecording = () => {
    try {
      const rec = mediaRecorderRef.current;
      if (rec && rec.state !== 'inactive') {
        rec.stop();
      } else {
        cleanupAudioResources();
      }
    } catch {
      cleanupAudioResources();
    }
    setRecorderStatus('stopped');
  };

  const handleResetTurnRecorder = () => {
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    cleanupAudioResources();
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setAudioBlob(null);
    setRecordSeconds(0);
    setTurnTranscript('');
    setRecorderStatus('idle');
    setMicNotice(null);
  };

  const handleCreateRoom = async () => {
    if (busyAction) return;
    setBusyAction('create');
    setBannerError(null);
    try {
      const room = await createGroupRoom({
        myProfile: effectiveProfile,
        topicId: selectedTopicId,
      });
      setActiveRoomId(room.id);
      setPrepNotes('');
      handleResetTurnRecorder();
      showToast(`Created waiting room ${room.roomCode}. Invite 2–3 friends to begin.`);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Unable to create group room.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction || !joinCodeInput.trim()) return;
    setBusyAction('join_code');
    setBannerError(null);
    try {
      const room = await joinGroupRoomByCode({
        roomCodeInput: joinCodeInput,
        myProfile: effectiveProfile,
      });
      setJoinCodeInput('');
      setActiveRoomId(room.id);
      setPrepNotes('');
      handleResetTurnRecorder();
      showToast(`Joined waiting room ${room.roomCode}.`);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Unable to join room with that code.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleAcceptInvite = async (inv: RoomInvitationRecord) => {
    if (busyAction) return;
    setBusyAction(`accept_inv_${inv.id}`);
    setBannerError(null);
    try {
      const room = await acceptRoomInvitationAndJoin({
        invitation: inv,
        myProfile: effectiveProfile,
      });
      setActiveRoomId(room.id);
      setPrepNotes('');
      handleResetTurnRecorder();
      showToast(`Joined ${inv.fromName}'s room (${room.roomCode}).`);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Could not join invited room.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeclineInvite = async (inv: RoomInvitationRecord) => {
    if (busyAction) return;
    setBusyAction(`decline_inv_${inv.id}`);
    try {
      await declineRoomInvitation(inv.id);
      showToast(`Declined room invitation from ${inv.fromName}.`);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Could not decline invitation.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(code);
      }
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  const handleInviteFriend = async (friend: {
    uid: string;
    studentId: string;
    displayName: string;
  }) => {
    if (!activeRoom || busyAction) return;
    setBusyAction(`invite_${friend.uid}`);
    setBannerError(null);
    try {
      await sendRoomInvitationToFriend({
        room: activeRoom,
        myProfile: effectiveProfile,
        friend,
        existingOutgoingInvites: outgoingRoomInvites,
      });
      showToast(`Sent room invitation to ${friend.displayName} (${friend.studentId}).`);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Could not send room invitation.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleLeaveWaitingRoom = async () => {
    if (!activeRoom || busyAction) return;
    setBusyAction('leave_room');
    setBannerError(null);
    try {
      await leaveWaitingRoom({ roomId: activeRoom.id, myUid });
      setActiveRoomId(null);
      showToast('Left the waiting room.');
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Could not leave waiting room.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelWaitingRoom = async () => {
    if (!activeRoom || busyAction) return;
    setBusyAction('cancel_room');
    setBannerError(null);
    try {
      await cancelWaitingRoom({
        roomId: activeRoom.id,
        roomCode: activeRoom.roomCode,
      });
      setActiveRoomId(null);
      showToast('Waiting room cancelled.');
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Could not cancel waiting room.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartPreparation = async () => {
    if (!activeRoom || busyAction) return;
    setBusyAction('start_prep');
    setBannerError(null);
    try {
      await startGroupPreparationPhase(activeRoom.id);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Unable to start preparation phase.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitSpokenTurn = async () => {
    if (!activeRoom || submittingTurn) return;
    const clean = turnTranscript.trim();
    if (!clean) {
      setMicNotice(
        'Record audio (with transcription) or enter your spoken response in the transcript box before submitting.'
      );
      return;
    }

    setSubmittingTurn(true);
    setBannerError(null);
    setMicNotice(null);
    const myTurnCount = roomResponses.filter((r) => r.uid === myUid).length;
    const durationSec =
      recordSeconds > 0
        ? recordSeconds
        : Math.max(10, Math.round(clean.split(/\s+/).filter(Boolean).length * 0.45));

    try {
      await submitRoomSpokenResponse({
        roomId: activeRoom.id,
        myProfile: effectiveProfile,
        turnNumber: myTurnCount + 1,
        transcript: clean,
        durationSeconds: durationSec,
        hasAudioEvidence: Boolean(audioBlob && audioBlob.size > 800),
      });
      handleResetTurnRecorder();
      showToast('Your spoken turn was submitted to the group room.');
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to submit spoken turn.'
      );
    } finally {
      setSubmittingTurn(false);
    }
  };

  const handleCompleteSession = async () => {
    if (!activeRoom || busyAction) return;
    setBusyAction('complete_session');
    setBannerError(null);
    try {
      await completeAndAssessGroupRoom({ room: activeRoom, isAutoTimeout: false });
      showToast('Group session completed & evidence-based AI feedback saved.');
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Cannot complete session yet.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  // =========================================================
  // ACTIVE ROOM VIEW (Waiting / Preparation / Discussion / Completed)
  // =========================================================
  if (activeRoomId) {
    if (!activeRoom) {
      return (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
          <Loader2 className="w-6 h-6 animate-spin text-[#1E3A8A] mx-auto" />
          <div className="text-sm font-semibold text-slate-800">
            Syncing live Firestore room...
          </div>
          {roomSyncError && (
            <p className="text-xs text-red-600">{roomSyncError}</p>
          )}
          <button
            type="button"
            onClick={() => setActiveRoomId(null)}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
          >
            Return to Lobby
          </button>
        </div>
      );
    }

    const isHost = activeRoom.hostUid === myUid;
    const canStartSession =
      activeRoom.participantCount >= 3 && activeRoom.participantCount <= 4;

    // 1. WAITING ROOM
    if (activeRoom.sessionStatus === 'waiting') {
      const missingNeeded = Math.max(0, 3 - activeRoom.participantCount);
      return (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <button
                type="button"
                onClick={() => setActiveRoomId(null)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline mb-2"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Group Lobby (stay in room)
              </button>
              <h1 className="text-2xl font-display font-bold text-slate-900">
                Waiting Room · {activeRoom.topic}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                {missingNeeded > 0
                  ? `${activeRoom.participantCount} of 3 required participants joined — Waiting for ${missingNeeded} more ${missingNeeded === 1 ? 'friend' : 'friends'}...`
                  : `Ready to start! ${activeRoom.participantCount} of 4 participants joined.`}
              </p>
            </div>

            <div className="px-4 py-3 rounded-2xl bg-[#F4F8FD] border border-blue-100 flex items-center gap-3 shrink-0">
              <div>
                <div className="text-[11px] font-semibold text-slate-500">Room Code</div>
                <div className="text-lg font-mono font-bold text-[#1E3A8A] tabular-nums">
                  {activeRoom.roomCode}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCode(activeRoom.roomCode)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-[#1E3A8A] text-xs font-semibold text-[#1E3A8A]"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#10B981]" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Code
                  </>
                )}
              </button>
            </div>
          </div>

          {bannerError && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-center justify-between gap-2">
              <span>{bannerError}</span>
              <button type="button" onClick={() => setBannerError(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {bannerSuccess && (
            <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-xs font-semibold text-emerald-950">
              {bannerSuccess}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Participant Slots 1-4 */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-display font-bold text-slate-900">
                    Participants ({activeRoom.participantCount} / 4 · Min 3 Required)
                  </h2>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                      canStartSession
                        ? 'bg-[#ECFDF5] border border-[#A7F3D0] text-emerald-900'
                        : 'bg-amber-50 border border-amber-200 text-amber-800'
                    }`}
                  >
                    {canStartSession ? 'Ready to Start' : 'Waiting for Peers'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[0, 1, 2, 3].map((slotIdx) => {
                    const p = activeRoom.participants[slotIdx];
                    if (!p) {
                      return (
                        <div
                          key={slotIdx}
                          className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 flex items-center gap-3 text-xs text-slate-400"
                        >
                          <Users className="w-4 h-4" />
                          <span>
                            Slot {slotIdx + 1}{' '}
                            {slotIdx < 3 ? '(Required)' : '(Optional 4th)'}
                          </span>
                        </div>
                      );
                    }
                    const slotHost = p.uid === activeRoom.hostUid;
                    return (
                      <div
                        key={p.uid}
                        className="p-4 rounded-xl border border-blue-100 bg-[#F4F8FD] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <AvatarBadge
                            name={p.displayName}
                            avatarId={p.avatarId}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 truncate">
                              {p.displayName} {p.uid === myUid ? '(You)' : ''}
                            </div>
                            <div className="text-[11px] font-mono text-[#1E3A8A]">
                              {p.studentId}
                            </div>
                          </div>
                        </div>
                        {slotHost && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#1E3A8A] text-white text-[10px] font-semibold shrink-0">
                            <Crown className="w-3 h-3 text-[#A7F3D0]" />
                            Host
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Host Topic Picker */}
                {isHost && (
                  <div className="pt-4 border-t border-slate-100 space-y-2">
                    <label
                      htmlFor="waiting-topic-select"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Discussion Topic (Host can change before start)
                    </label>
                    <select
                      id="waiting-topic-select"
                      value={activeRoom.topicId}
                      onChange={(e) =>
                        void updateWaitingRoomTopic({
                          roomId: activeRoom.id,
                          topicId: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-800 bg-white focus:outline-none focus:border-[#1E3A8A]"
                    >
                      {GROUP_DISCUSSION_TOPICS.map((t) => (
                        <option key={t.id} value={t.id}>
                          [{t.category}] {t.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                  <div className="font-semibold text-slate-800">Prompt & Timing Rules</div>
                  <p>{activeRoom.prompt}</p>
                  <p className="text-slate-500 pt-1">
                    Sync flow: <strong>3:00 Preparation</strong> → auto{' '}
                    <strong>
                      {activeRoom.participantCount >= 4
                        ? '8:00 min / 12:00 max Discussion'
                        : '7:00 min / 9:00 max Discussion'}
                    </strong>
                    .
                  </p>
                </div>

                {/* Room Action Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleLeaveWaitingRoom()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Leave Room
                    </button>
                    {isHost && (
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => void handleCancelWaitingRoom()}
                        className="px-3.5 py-2 rounded-xl border border-red-200 hover:bg-red-50 text-xs font-semibold text-red-700"
                      >
                        Cancel Room
                      </button>
                    )}
                  </div>

                  {isHost ? (
                    <button
                      type="button"
                      disabled={!canStartSession || Boolean(busyAction)}
                      onClick={() => void handleStartPreparation()}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-45 text-white text-sm font-semibold transition-colors"
                    >
                      {busyAction === 'start_prep' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Play className="w-4 h-4" />
                      )}
                      Start 3:00 Prep & Session
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500">
                      Waiting for host ({activeRoom.hostName}) to start...
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Invite Friends Panel */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div>
                <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#10B981]" />
                  Invite Friends to Room
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Send real-time Firestore room invitations to your connected friends.
                </p>
              </div>

              {invitableFriends.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center space-y-2">
                  <p>No friends added yet.</p>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('friends')}
                      className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] text-white font-semibold"
                    >
                      Add Friends by Student ID
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                  {invitableFriends.map((friend) => {
                    const inRoom = activeRoom.participantUids.includes(friend.uid);
                    const pendingInvite = outgoingRoomInvites.find(
                      (inv) =>
                        inv.roomId === activeRoom.id &&
                        inv.toUid === friend.uid &&
                        inv.status === 'pending'
                    );
                    return (
                      <div
                        key={friend.uid}
                        className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AvatarBadge
                            name={friend.displayName}
                            avatarId={friend.avatarId}
                            size="sm"
                            availability={friend.availability}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {friend.displayName}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {friend.studentId}
                            </div>
                          </div>
                        </div>

                        {inRoom ? (
                          <span className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] text-emerald-900 text-[11px] font-semibold">
                            Joined
                          </span>
                        ) : pendingInvite ? (
                          <button
                            type="button"
                            onClick={() =>
                              void cancelOutgoingRoomInvitation(pendingInvite.id)
                            }
                            className="px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-semibold"
                          >
                            Cancel Invite
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={
                              activeRoom.participantCount >= 4 ||
                              busyAction === `invite_${friend.uid}`
                            }
                            onClick={() => void handleInviteFriend(friend)}
                            className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-45 text-white text-xs font-semibold"
                          >
                            Invite
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    // 2. SYNCHRONIZED PREPARATION PHASE (3:00)
    if (activeRoom.sessionStatus === 'preparation') {
      const prepLeft = computeRemainingSeconds(activeRoom.preparationEndsAtMs, nowMs);
      return (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border-2 border-[#1E3A8A] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-[#10B981] mb-1">
                Synchronized Group Preparation · Room {activeRoom.roomCode}
              </div>
              <h1 className="text-2xl font-display font-bold text-slate-900">
                {activeRoom.topic}
              </h1>
              <p className="text-sm text-slate-600 mt-1">{activeRoom.prompt}</p>
            </div>

            <div className="px-5 py-3 rounded-2xl bg-[#F4F8FD] border border-blue-200 text-center shrink-0">
              <div className="text-[11px] font-semibold text-[#1E3A8A]">
                Prep Countdown
              </div>
              <div className="text-3xl font-mono font-extrabold text-[#1E3A8A] tabular-nums">
                {formatDuration(prepLeft)}
              </div>
              <div className="text-[10px] text-slate-500">
                Auto-transitions to Discussion
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-blue-200 bg-[#F4F8FD] p-4 flex items-start gap-3 text-xs text-[#1E3A8A]">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Recorded Practice Workflow:</strong> Room timers, topic prompts, and
              spoken turn submissions synchronize live across all participants. Live
              peer-to-peer WebRTC voice streaming is not active—each participant records
              and submits their own spoken turns individually once the discussion begins.
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="text-base font-display font-bold text-slate-900">
                Discussion Angles to Prepare
              </h2>
              <ul className="space-y-2">
                {activeRoom.guidingPoints.map((pt, idx) => (
                  <li
                    key={idx}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700"
                  >
                    {pt}
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="text-base font-display font-bold text-slate-900">
                Personal Preparation Notes (Private)
              </h2>
              <textarea
                rows={7}
                value={prepNotes}
                onChange={(e) => setPrepNotes(e.target.value)}
                placeholder="Jot down your main point, real-world example, and MUET transition phrases while the 3:00 timer runs..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
          </div>
        </div>
      );
    }

    // 3. SYNCHRONIZED DISCUSSION PHASE (7-9m or 8-12m)
    if (activeRoom.sessionStatus === 'discussion') {
      const limits = getGroupDiscussionLimits(activeRoom.participantCount);
      const elapsedSec = computeElapsedSeconds(
        activeRoom.discussionStartedAtMs,
        nowMs,
        limits.maxSeconds
      );
      const minLeftSec = computeRemainingSeconds(
        activeRoom.minimumDiscussionEndsAtMs,
        nowMs
      );
      const maxLeftSec = computeRemainingSeconds(
        activeRoom.maximumDiscussionEndsAtMs,
        nowMs
      );
      const canFinishManually = minLeftSec === 0;
      const myTurnsCount = roomResponses.filter((r) => r.uid === myUid).length;

      return (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#10B981] mb-1">
                Discussion Active · Room {activeRoom.roomCode} ·{' '}
                {activeRoom.participantCount} Participants
              </div>
              <h1 className="text-xl font-display font-bold text-slate-900">
                {activeRoom.topic}
              </h1>
              <p className="text-xs text-slate-600 mt-1">{activeRoom.prompt}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div className="px-3.5 py-2 rounded-xl bg-[#F4F8FD] border border-blue-100 text-center">
                <div className="text-[10px] text-slate-500">Elapsed</div>
                <div className="text-lg font-mono font-bold text-[#1E3A8A] tabular-nums">
                  {formatDuration(elapsedSec)}
                </div>
              </div>
              <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-center">
                <div className="text-[10px] text-amber-800">
                  Min ({Math.round(limits.minSeconds / 60)}m)
                </div>
                <div className="text-lg font-mono font-bold text-amber-950 tabular-nums">
                  {canFinishManually ? 'Met' : formatDuration(minLeftSec)}
                </div>
              </div>
              <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-center">
                <div className="text-[10px] text-slate-500">
                  Max Auto-End ({Math.round(limits.maxSeconds / 60)}m)
                </div>
                <div className="text-lg font-mono font-bold text-slate-900 tabular-nums">
                  {formatDuration(maxLeftSec)}
                </div>
              </div>

              {isHost && (
                <button
                  type="button"
                  disabled={!canFinishManually || busyAction === 'complete_session'}
                  onClick={() => void handleCompleteSession()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-45 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  {busyAction === 'complete_session' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Award className="w-4 h-4" />
                  )}
                  Finish & Assess Session
                </button>
              )}
            </div>
          </div>

          {bannerError && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              {bannerError}
            </div>
          )}
          {bannerSuccess && (
            <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-xs font-semibold text-emerald-950">
              {bannerSuccess}
            </div>
          )}

          {/* Participants Strip (honest turn counts, zero fake live audio waves) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {activeRoom.participants.map((p) => {
              const pTurns = roomResponses.filter((r) => r.uid === p.uid).length;
              return (
                <div
                  key={p.uid}
                  className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarBadge
                      name={p.displayName}
                      avatarId={p.avatarId}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {p.displayName} {p.uid === myUid ? '(You)' : ''}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {p.studentId}
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-1 rounded-lg bg-[#F4F8FD] text-[#1E3A8A] text-[11px] font-mono font-semibold shrink-0">
                    {pTurns} {pTurns === 1 ? 'turn' : 'turns'}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Synced Group Responses Feed */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col h-[500px]">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h2 className="text-sm font-display font-bold text-slate-900">
                  Synced Group Discussion Turns ({roomResponses.length})
                </h2>
                <span className="text-xs text-slate-500">
                  Your turns: {myTurnsCount}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto py-4 space-y-3">
                {roomResponses.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-center text-xs text-slate-500 p-6">
                    Record and submit your first spoken turn on the right. Every submitted
                    turn syncs live to all room participants and counts as real assessment
                    evidence.
                  </div>
                ) : (
                  roomResponses.map((resp) => {
                    const isMine = resp.uid === myUid;
                    return (
                      <div
                        key={resp.id}
                        className={`p-3.5 rounded-2xl border text-xs space-y-1 ${
                          isMine
                            ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                            : 'bg-[#F4F8FD] text-slate-800 border-blue-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-semibold ${
                              isMine ? 'text-[#A7F3D0]' : 'text-[#1E3A8A]'
                            }`}
                          >
                            {resp.displayName} ({resp.studentId}) · Turn #{resp.turnNumber}
                          </span>
                          <span className="opacity-75 font-mono">
                            {formatDuration(resp.durationSeconds)}
                            {resp.hasAudioEvidence ? ' · Audio' : ''}
                          </span>
                        </div>
                        <p className="text-sm leading-relaxed">{resp.transcript}</p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Own Spoken Turn Recorder & Submit */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-display font-bold text-slate-900">
                    Record Your Spoken Turn
                  </h2>
                  <p className="text-xs text-slate-500">
                    Recorded practice · Auto-transcribed via Gemini
                  </p>
                </div>
                <span className="font-mono font-bold text-sm text-[#1E3A8A] tabular-nums">
                  {formatDuration(recordSeconds)}
                </span>
              </div>

              <div className="h-14 rounded-xl bg-[#F4F8FD] border border-blue-100 px-3 flex items-center justify-center gap-1.5">
                {levelBars.map((bar, idx) => (
                  <div
                    key={idx}
                    className={`w-1.5 rounded-full transition-all duration-75 ${
                      recorderStatus === 'recording'
                        ? 'bg-[#10B981]'
                        : recorderStatus === 'paused'
                          ? 'bg-amber-400'
                          : 'bg-[#1E3A8A]/25'
                    }`}
                    style={{
                      height: `${recorderStatus === 'recording' ? bar : 20}%`,
                    }}
                  />
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {recorderStatus === 'idle' || recorderStatus === 'stopped' ? (
                  <button
                    type="button"
                    disabled={submittingTurn}
                    onClick={() => void handleStartTurnRecording()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-xs font-semibold"
                  >
                    <Mic className="w-3.5 h-3.5 text-[#A7F3D0]" />
                    {recorderStatus === 'stopped' ? 'Re-record Turn' : 'Record Turn'}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handlePauseResumeTurnRecording}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold"
                    >
                      {recorderStatus === 'recording' ? (
                        <>
                          <Pause className="w-3.5 h-3.5" /> Pause
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" /> Resume
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleStopTurnRecording}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" /> Stop
                    </button>
                  </>
                )}
              </div>

              {audioUrl && (
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                  <audio controls src={audioUrl} className="w-full h-8" />
                </div>
              )}

              {micNotice && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  {micNotice}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="live-group-transcript" className="font-semibold text-slate-700">
                    Spoken Transcript
                  </label>
                  <span className="text-slate-400">
                    {transcribing ? 'Transcribing...' : 'Editable before submit'}
                  </span>
                </div>
                <textarea
                  id="live-group-transcript"
                  rows={4}
                  value={turnTranscript}
                  onChange={(e) => setTurnTranscript(e.target.value)}
                  placeholder="Speak using Record Turn or enter your spoken contribution directly here..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <button
                type="button"
                disabled={
                  submittingTurn ||
                  recorderStatus === 'recording' ||
                  !turnTranscript.trim()
                }
                onClick={() => void handleSubmitSpokenTurn()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-45 text-white text-xs font-semibold"
              >
                {submittingTurn ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Submit Spoken Turn to Group
              </button>
            </div>
          </div>
        </div>
      );
    }

    // 4. COMPLETED SESSION RESULTS VIEW (Evidence-gated per participant)
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border-2 border-[#10B981] p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="text-xs font-semibold text-[#10B981] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                Group Session Completed · Room {activeRoom.roomCode}
              </div>
              <h1 className="text-2xl font-display font-bold text-slate-900 mt-1">
                {activeRoom.topic}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {matchedCompletedSession?.assessmentSummary ||
                  'Loading evidence-verified group assessment...'}
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {matchedCompletedSession?.overallGroupScore !== null &&
                matchedCompletedSession?.overallGroupScore !== undefined && (
                  <div className="px-4 py-2 rounded-xl bg-[#F4F8FD] border border-blue-100 text-center">
                    <div className="text-[11px] text-slate-500">Assessed Avg</div>
                    <div className="text-2xl font-display font-bold text-[#1E3A8A] tabular-nums">
                      {matchedCompletedSession.overallGroupScore}
                      <span className="text-xs font-normal text-slate-400">/100</span>
                    </div>
                  </div>
                )}
              <button
                type="button"
                onClick={() => setActiveRoomId(null)}
                className="px-4 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-xs font-semibold"
              >
                Return to Lobby
              </button>
            </div>
          </div>

          {!matchedCompletedSession ? (
            <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#1E3A8A]" />
              <span>Finalizing evidence-based group scores...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {matchedCompletedSession.participantResults.map((pr) => (
                <div
                  key={pr.uid}
                  className={`p-5 rounded-2xl border space-y-3 ${
                    pr.assessed
                      ? 'bg-white border-slate-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {pr.displayName} {pr.uid === myUid ? '(You)' : ''}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {pr.studentId} · {pr.turnCount}{' '}
                        {pr.turnCount === 1 ? 'turn' : 'turns'}
                      </div>
                    </div>
                    {pr.assessed && pr.overallGroupScore !== null ? (
                      <div className="text-right">
                        <div className="text-xl font-mono font-bold text-[#1E3A8A] tabular-nums">
                          {pr.overallGroupScore}/100
                        </div>
                        <div className="text-[11px] text-[#10B981] font-semibold">
                          {pr.proficiencyLevel}
                        </div>
                      </div>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-semibold">
                        Not Assessed
                      </span>
                    )}
                  </div>

                  {!pr.assessed ? (
                    <p className="text-xs text-slate-500">
                      No speaking recording or transcript submitted during this session. No
                      fabricated score was generated.
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-[#F4F8FD]">
                          <div className="text-slate-500">Contribution</div>
                          <div className="font-mono font-bold text-[#1E3A8A]">
                            {pr.contributionScore}/100
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#ECFDF5]">
                          <div className="text-emerald-800">Collaboration</div>
                          <div className="font-mono font-bold text-emerald-950">
                            {pr.collaborativeScore}/100
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed">{pr.summary}</p>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================
  // LOBBY VIEW (Create / Join / Invitations / Recent Sessions)
  // =========================================================
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#10B981] mb-1">
            Live Firestore Group Rooms · 3–4 Participants
          </div>
          <h1 className="text-2xl font-display font-bold text-slate-900 flex items-center gap-2.5">
            <UsersRound className="w-6 h-6 text-[#1E3A8A]" />
            Group Speaking Rooms
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Create or join a synchronized MUET discussion room with real friends (3:00 prep +
            7–12 min speaking).
          </p>
        </div>

        <div className="px-4 py-3 rounded-2xl bg-[#F4F8FD] border border-blue-100 shrink-0">
          <div className="text-[11px] font-semibold text-slate-500">My Student ID</div>
          <div className="text-base font-mono font-bold text-[#1E3A8A]">{session.id}</div>
        </div>
      </div>

      {/* Resume Active/Waiting Room Banner */}
      {activeJoinableRooms.length > 0 && (
        <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-emerald-950">
            <strong>Active Room Ready:</strong> {activeJoinableRooms[0].topic} (Code:{' '}
            <span className="font-mono font-bold">{activeJoinableRooms[0].roomCode}</span> ·{' '}
            {activeJoinableRooms[0].sessionStatus})
          </div>
          <button
            type="button"
            onClick={() => setActiveRoomId(activeJoinableRooms[0].id)}
            className="px-4 py-2 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Enter Room Now
          </button>
        </div>
      )}

      {bannerError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-center justify-between gap-2">
          <span>{bannerError}</span>
          <button type="button" onClick={() => setBannerError(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {bannerSuccess && (
        <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-xs font-semibold text-emerald-950">
          {bannerSuccess}
        </div>
      )}

      {/* Lobby Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-slate-200 w-fit">
        {(
          [
            { id: 'create', label: 'Create Room' },
            { id: 'join', label: 'Join Room' },
            {
              id: 'invitations',
              label: `Invitations (${pendingIncomingInvites.length})`,
            },
            {
              id: 'history',
              label: `My Recent Group Sessions (${firestoreGroupSessions.length})`,
            },
          ] as Array<{ id: LobbyTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setLobbyTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              lobbyTab === tab.id
                ? 'bg-[#1E3A8A] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: CREATE ROOM */}
      {lobbyTab === 'create' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-display font-bold text-slate-900">
                Create a New Waiting Room
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pick a topic, then invite 2–3 friends or share your Room Code.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const others = GROUP_DISCUSSION_TOPICS.filter(
                  (t) => t.id !== selectedTopicId
                );
                const pick = others[Math.floor(Math.random() * others.length)];
                if (pick) setSelectedTopicId(pick.id);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-emerald-950 text-xs font-semibold"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#10B981]" />
              Random Topic
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {GROUP_DISCUSSION_TOPICS.map((t) => {
              const active = t.id === selectedTopicId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTopicId(t.id)}
                  className={`text-left p-4 rounded-xl border transition-colors ${
                    active
                      ? 'bg-[#F4F8FD] border-[#1E3A8A]'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-[11px] text-slate-500">{t.category}</div>
                  <div
                    className={`text-sm font-semibold mt-0.5 ${
                      active ? 'text-[#1E3A8A]' : 'text-slate-900'
                    }`}
                  >
                    {t.title}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            <strong className="text-slate-800">Prompt: </strong>
            {selectedTopic.prompt}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <span className="text-xs text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#10B981]" />
              Requires 3–4 participants to begin timed preparation
            </span>
            <button
              type="button"
              disabled={busyAction === 'create'}
              onClick={() => void handleCreateRoom()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-50 text-white text-sm font-semibold"
            >
              {busyAction === 'create' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4 text-[#A7F3D0]" />
              )}
              Create Waiting Room
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: JOIN ROOM BY CODE */}
      {lobbyTab === 'join' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900">
              Join Room by Room Code
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter the room code shared by your classmate (e.g. SB-7K4M2P).
            </p>
          </div>

          <form onSubmit={(e) => void handleJoinByCode(e)} className="flex gap-2 max-w-md">
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value)}
              placeholder="e.g. SB-7K4M2P"
              className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono uppercase text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
            />
            <button
              type="submit"
              disabled={busyAction === 'join_code' || !joinCodeInput.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-45 text-white text-xs font-semibold"
            >
              {busyAction === 'join_code' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              Join Room
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: INCOMING INVITATIONS */}
      {lobbyTab === 'invitations' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#10B981]" />
            Pending Room Invitations ({pendingIncomingInvites.length})
          </h2>

          {pendingIncomingInvites.length === 0 ? (
            <p className="text-xs text-slate-500">
              No pending group room invitations right now.
            </p>
          ) : (
            <div className="space-y-3">
              {pendingIncomingInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-emerald-950">{inv.topic}</div>
                    <div className="text-xs text-emerald-800 mt-0.5">
                      Invited by {inv.fromName} ({inv.fromStudentId}) · Code:{' '}
                      <span className="font-mono font-bold">{inv.roomCode}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleAcceptInvite(inv)}
                      className="px-3.5 py-2 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Accept & Join
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleDeclineInvite(inv)}
                      className="px-3.5 py-2 rounded-xl border border-emerald-300 text-emerald-900 text-xs font-semibold"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: RECENT GROUP SESSIONS HISTORY */}
      {lobbyTab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-[#1E3A8A]" />
            My Recent Group Sessions ({firestoreGroupSessions.length})
          </h2>

          {firestoreGroupSessions.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
              No completed Firestore group sessions yet. Create or join a room with friends to
              complete your first timed discussion.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {firestoreGroupSessions.map((sess) => {
                const mine = sess.participantResults.find((p) => p.uid === myUid);
                return (
                  <button
                    key={sess.id}
                    type="button"
                    onClick={() => setInspectedGroupSession(sess)}
                    className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[#F4F8FD] px-3 rounded-xl transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500">
                        {sess.category} · {formatShortDate(sess.completedAtISO)} ·{' '}
                        {sess.participantResults.length} participants · Code {sess.roomCode}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {sess.topic}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      {mine?.assessed && mine.overallGroupScore !== null ? (
                        <span className="font-mono font-bold text-sm text-[#1E3A8A]">
                          {mine.overallGroupScore}/100
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-slate-400">
                          Not Assessed
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Group Session Details Modal */}
      {inspectedGroupSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <div className="text-xs text-slate-500">
                  {inspectedGroupSession.category} ·{' '}
                  {formatShortDate(inspectedGroupSession.completedAtISO)} ·{' '}
                  {formatDuration(inspectedGroupSession.discussionSeconds)} discussion
                </div>
                <h3 className="text-lg font-display font-bold text-slate-900">
                  {inspectedGroupSession.topic}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedGroupSession(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <p className="text-xs text-slate-600">
                {inspectedGroupSession.assessmentSummary}
              </p>
              {inspectedGroupSession.participantResults.map((pr) => (
                <div
                  key={pr.uid}
                  className="p-4 rounded-xl border border-slate-200 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">
                      {pr.displayName} ({pr.studentId})
                    </span>
                    <span className="text-xs font-mono font-bold text-[#1E3A8A]">
                      {pr.assessed && pr.overallGroupScore !== null
                        ? `${pr.overallGroupScore}/100 · ${pr.proficiencyLevel}`
                        : 'No recording/transcript — Not assessed'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{pr.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
