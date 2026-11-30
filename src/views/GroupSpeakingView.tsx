import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  UsersRound,
  Copy,
  Check,
  UserPlus,
  Trash2,
  Shuffle,
  Play,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Award,
  MessageSquarePlus,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Bot,
  History,
  X,
  ArrowLeft,
} from 'lucide-react';
import { GROUP_DISCUSSION_TOPICS, SUGGESTED_CLASSMATES } from '../data/demoData';
import {
  AppView,
  BlockRecord,
  FirestoreGroupSessionRecord,
  FriendshipRecord,
  GroupAssessment,
  GroupAttemptRecord,
  GroupRoomRecord,
  GroupSessionRecord,
  GroupTurnMessage,
  RoomInvitationRecord,
  StudentPrivateStats,
  StudentPublicProfile,
  StudyBuddy,
  UserSession,
} from '../types';
import { formatShortDate } from '../utils/storage';
import { LiveGroupRoomsPanel } from '../components/LiveGroupRoomsPanel';

interface GroupSpeakingViewProps {
  session?: UserSession;
  myPublicProfile?: StudentPublicProfile | null;
  friendships?: FriendshipRecord[];
  blocks?: BlockRecord[];
  incomingRoomInvitations?: RoomInvitationRecord[];
  outgoingRoomInvites?: RoomInvitationRecord[];
  rooms?: GroupRoomRecord[];
  firestoreGroupSessions?: FirestoreGroupSessionRecord[];
  firestoreGroupAttempts?: GroupAttemptRecord[];
  userStats?: StudentPrivateStats;
  initialRoomIdToOpen?: string | null;
  onClearInitialRoomId?: () => void;
  onNavigate?: (view: AppView) => void;
  userBuddyId: string;
  userName: string;
  buddies: StudyBuddy[];
  groupSessions: GroupSessionRecord[];
  onUpdateBuddies: (buddies: StudyBuddy[]) => void;
  onSaveGroupSession: (record: GroupSessionRecord) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionConstructor(): (new () => SpeechRecognitionLike) | null {
  try {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    return win.SpeechRecognition || win.webkitSpeechRecognition || null;
  } catch {
    return null;
  }
}

function formatTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function parseFriendInput(raw: string, existingIds: Set<string>): StudyBuddy | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Match explicit SB-XXXX or STU-XXXX token anywhere in input
  const idMatch = trimmed.match(/\b([A-Za-z]{2,4}-\d{3,6})\b/);
  const matchedId = idMatch ? idMatch[1].toUpperCase() : null;

  const isEmail = trimmed.includes('@');
  let name = '';
  let email: string | undefined;
  let id = matchedId || '';

  if (isEmail) {
    email = trimmed;
    const localPart = trimmed.split('@')[0] || 'Classmate';
    name = localPart
      .split(/[._-]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  } else if (matchedId) {
    const remainder = trimmed
      .replace(idMatch![0], '')
      .replace(/[()[\],-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    name = remainder || `Classmate ${matchedId}`;
  } else {
    name = trimmed;
  }

  if (!id) {
    let hash = 1000;
    for (let i = 0; i < trimmed.length; i++) {
      hash = (hash * 31 + trimmed.charCodeAt(i)) % 9000;
    }
    let candidate = `SB-${1000 + hash}`;
    let bump = 1;
    while (existingIds.has(candidate)) {
      candidate = `SB-${1000 + ((hash + bump) % 9000)}`;
      bump++;
    }
    id = candidate;
  }

  return {
    id,
    name: name || `Study Buddy ${id}`,
    email,
    status: 'ready',
    proficiencyLevel: 'CEFR B2 · MUET Band 4',
    specialty: 'Collaborative peer speaking',
    addedAtISO: new Date().toISOString(),
  };
}

export const GroupSpeakingView: React.FC<GroupSpeakingViewProps> = ({
  session,
  myPublicProfile = null,
  friendships = [],
  blocks = [],
  incomingRoomInvitations = [],
  outgoingRoomInvites = [],
  rooms = [],
  firestoreGroupSessions = [],
  firestoreGroupAttempts = [],
  userStats,
  initialRoomIdToOpen,
  onClearInitialRoomId,
  onNavigate,
  userBuddyId,
  userName,
  buddies,
  groupSessions,
  onUpdateBuddies,
  onSaveGroupSession,
}) => {
  const isLiveFirebaseStudent = Boolean(session && !session.isDemo && session.uid);

  const [copiedId, setCopiedId] = useState(false);
  const [friendInput, setFriendInput] = useState('');
  const [friendNotice, setFriendNotice] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  // Group room setup state
  const [selectedBuddyIds, setSelectedBuddyIds] = useState<string[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState<string>(GROUP_DISCUSSION_TOPICS[0].id);

  // Active room state
  const [roomActive, setRoomActive] = useState(false);
  const [roomTeammates, setRoomTeammates] = useState<StudyBuddy[]>([]);
  const [roomTopic, setRoomTopic] = useState(GROUP_DISCUSSION_TOPICS[0]);
  const [turns, setTurns] = useState<GroupTurnMessage[]>([]);
  const [activeSpeakerId, setActiveSpeakerId] = useState<string>('you');
  const [turnDraft, setTurnDraft] = useState('');
  const [interimText, setInterimText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [micWarning, setMicWarning] = useState<string | null>(null);

  // Gemini turn & assessment state
  const [turnLoading, setTurnLoading] = useState(false);
  const [turnError, setTurnError] = useState<{
    text: string;
    canUseFallback: boolean;
    pendingAction: 'submit' | 'simulate';
    pendingText: string;
  } | null>(null);

  const [assessLoading, setAssessLoading] = useState(false);
  const [assessError, setAssessError] = useState<{
    text: string;
    canUseFallback: boolean;
  } | null>(null);
  const [roomAssessment, setRoomAssessment] = useState<GroupAssessment | null>(null);
  const [inspectedSession, setInspectedSession] = useState<GroupSessionRecord | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionConstructor()), []);

  const selectedTopic = useMemo(
    () =>
      GROUP_DISCUSSION_TOPICS.find((t) => t.id === selectedTopicId) ??
      GROUP_DISCUSSION_TOPICS[0],
    [selectedTopicId]
  );

  // Keep selectedBuddyIds synced if buddies are removed
  useEffect(() => {
    const validSet = new Set(buddies.map((b) => b.id));
    setSelectedBuddyIds((prev) => prev.filter((id) => validSet.has(id)));
  }, [buddies]);

  useEffect(() => {
    if (roomActive) {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [turns, turnLoading, roomAssessment, roomActive]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const handleCopyBuddyId = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(userBuddyId);
      }
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    }
  };

  const handleAddFriendByInput = (e: React.FormEvent) => {
    e.preventDefault();
    setFriendNotice(null);

    const existingIds = new Set(buddies.map((b) => b.id.toUpperCase()));
    const raw = friendInput.trim();
    if (!raw) {
      setFriendNotice({
        type: 'error',
        text: 'Enter a classmate’s Buddy ID (e.g. SB-4821), name, or email address.',
      });
      return;
    }

    // Check if matching a suggested classmate first
    const matchedSuggested = SUGGESTED_CLASSMATES.find(
      (s) =>
        s.id.toLowerCase() === raw.toLowerCase() ||
        s.name.toLowerCase() === raw.toLowerCase() ||
        (s.email && s.email.toLowerCase() === raw.toLowerCase())
    );

    const newBuddy: StudyBuddy | null = matchedSuggested
      ? { ...matchedSuggested, addedAtISO: new Date().toISOString() }
      : parseFriendInput(raw, existingIds);

    if (!newBuddy) {
      setFriendNotice({ type: 'error', text: 'Could not read that Buddy ID or name.' });
      return;
    }

    if (newBuddy.id.toUpperCase() === userBuddyId.toUpperCase()) {
      setFriendNotice({
        type: 'error',
        text: 'That is your own Buddy ID! Add a classmate to start a group room.',
      });
      return;
    }

    if (existingIds.has(newBuddy.id.toUpperCase())) {
      setFriendNotice({
        type: 'error',
        text: `${newBuddy.name} (${newBuddy.id}) is already in your Study Buddies list.`,
      });
      return;
    }

    const updated = [newBuddy, ...buddies];
    onUpdateBuddies(updated);
    setFriendInput('');
    setFriendNotice({
      type: 'success',
      text: `Added ${newBuddy.name} (${newBuddy.id}) to your Study Buddies.`,
    });

    if (selectedBuddyIds.length < 3) {
      setSelectedBuddyIds((prev) => [...prev, newBuddy.id]);
    }
  };

  const handleQuickAddSuggested = (suggested: Omit<StudyBuddy, 'addedAtISO'>) => {
    setFriendNotice(null);
    if (buddies.some((b) => b.id.toUpperCase() === suggested.id.toUpperCase())) {
      return;
    }
    const added: StudyBuddy = {
      ...suggested,
      addedAtISO: new Date().toISOString(),
    };
    onUpdateBuddies([added, ...buddies]);
    if (selectedBuddyIds.length < 3) {
      setSelectedBuddyIds((prev) => [...prev, added.id]);
    }
  };

  const handleRemoveBuddy = (id: string) => {
    onUpdateBuddies(buddies.filter((b) => b.id !== id));
    setSelectedBuddyIds((prev) => prev.filter((item) => item !== id));
  };

  const toggleBuddySelection = (id: string) => {
    setSelectedBuddyIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const handleRandomTopic = () => {
    const others = GROUP_DISCUSSION_TOPICS.filter((t) => t.id !== selectedTopicId);
    const pool = others.length > 0 ? others : GROUP_DISCUSSION_TOPICS;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    setSelectedTopicId(picked.id);
  };

  const handleLaunchRoom = () => {
    const chosen = buddies.filter((b) => selectedBuddyIds.includes(b.id)).slice(0, 3);
    if (chosen.length < 2) return;

    const topicObj = selectedTopic;
    const openingTurn: GroupTurnMessage = {
      id: `mod-open-${Date.now()}`,
      speakerId: 'moderator',
      speakerName: 'SpeakBuddy AI Moderator',
      speakerRole: 'moderator',
      text: `Welcome ${userName.split(' ')[0]}, ${chosen.map((c) => c.name.split(' ')[0]).join(' & ')}! Today's MUET group topic is "${topicObj.title}". ${topicObj.prompt} Who would like to share the opening perspective?`,
      timestampISO: new Date().toISOString(),
      source: 'gemini',
    };

    setRoomTeammates(chosen);
    setRoomTopic(topicObj);
    setTurns([openingTurn]);
    setActiveSpeakerId('you');
    setTurnDraft('');
    setInterimText('');
    setMicWarning(null);
    setTurnError(null);
    setAssessError(null);
    setRoomAssessment(null);
    setRoomActive(true);
  };

  const handleLeaveRoom = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setIsRecording(false);
    setRoomActive(false);
  };

  const toggleMicTurn = () => {
    if (isRecording) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
      setInterimText('');
      setIsRecording(false);
      return;
    }

    const SpeechRec = getSpeechRecognitionConstructor();
    if (!SpeechRec) {
      setMicWarning(
        'Live voice transcription is unavailable in this browser. Type or edit your speaking turn directly below.'
      );
      return;
    }

    setMicWarning(null);
    try {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.onresult = (evt) => {
        try {
          let finalChunk = '';
          let interim = '';
          for (let i = evt.resultIndex; i < evt.results.length; i++) {
            const r = evt.results[i];
            const t = r?.[0]?.transcript ?? '';
            if (r.isFinal) finalChunk += t + ' ';
            else interim += t;
          }
          if (finalChunk.trim()) {
            setTurnDraft((prev) =>
              prev ? `${prev.trim()} ${finalChunk.trim()}` : finalChunk.trim()
            );
          }
          setInterimText(interim);
        } catch {
          // ignore
        }
      };
      rec.onerror = (evt) => {
        const code = evt?.error;
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setMicWarning(
            'Microphone permission was denied. You can still type your speaking turn below.'
          );
        } else {
          setMicWarning(
            'Voice capture was interrupted. Feel free to type or edit your turn below.'
          );
        }
        setIsRecording(false);
      };
      rec.onend = () => {
        setInterimText('');
        setIsRecording(false);
        recognitionRef.current = null;
      };
      rec.start();
      recognitionRef.current = rec;
      setIsRecording(true);
    } catch {
      setMicWarning(
        'Could not start microphone transcription. Please type your speaking turn below.'
      );
      setIsRecording(false);
    }
  };

  const executeGroupTurn = async (options: {
    simulateOnly: boolean;
    overrideText?: string;
    useFallback?: boolean;
  }) => {
    if (turnLoading || assessLoading) return;

    const combinedText = (
      options.overrideText ??
      [turnDraft.trim(), interimText.trim()].filter(Boolean).join(' ')
    ).trim();

    if (!options.simulateOnly && !combinedText) {
      setTurnError({
        text: 'Please speak or type your turn before submitting to the group.',
        canUseFallback: false,
        pendingAction: 'submit',
        pendingText: '',
      });
      return;
    }

    if (isRecording) {
      toggleMicTurn();
    }

    setTurnError(null);
    setTurnLoading(true);

    let workingTurns = turns;
    const isRetryAfterFailure = Boolean(options.overrideText);

    if (!options.simulateOnly && !isRetryAfterFailure) {
      const userMessage: GroupTurnMessage = {
        id: `you-${Date.now()}`,
        speakerId: 'you',
        speakerName: `${userName} (You)`,
        speakerRole: 'you',
        text: combinedText,
        timestampISO: new Date().toISOString(),
      };
      workingTurns = [...turns, userMessage];
      setTurns(workingTurns);
      setTurnDraft('');
      setInterimText('');
      setActiveSpeakerId('you');
    }

    try {
      const response = await fetch('/api/group/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: roomTopic.title,
          prompt: roomTopic.prompt,
          userTurn: options.simulateOnly ? '' : combinedText,
          turns: workingTurns.map((t) => ({
            speakerName: t.speakerName,
            speakerRole: t.speakerRole,
            text: t.text,
          })),
          teammates: roomTeammates.map((tm) => ({
            id: tm.id,
            name: tm.name,
            specialty: tm.specialty,
          })),
          simulateOnly: options.simulateOnly,
          useFallback: Boolean(options.useFallback),
        }),
      });

      let data: Record<string, unknown> | null = null;
      try {
        data = (await response.json()) as Record<string, unknown>;
      } catch {
        data = null;
      }

      if (!response.ok || !data || !Array.isArray(data.responses)) {
        const message =
          data && typeof data.error === 'string'
            ? data.error
            : 'Unable to reach Gemini AI for group responses right now.';
        setTurnError({
          text: message,
          canUseFallback: data?.canUseFallback !== false && response.status !== 400,
          pendingAction: options.simulateOnly ? 'simulate' : 'submit',
          pendingText: combinedText,
        });
        return;
      }

      const source: 'gemini' | 'fallback' =
        data.source === 'fallback' || data.fallbackMode ? 'fallback' : 'gemini';

      const newMessages: GroupTurnMessage[] = (
        data.responses as Array<{
          speakerId: string;
          speakerName: string;
          speakerRole: 'teammate' | 'moderator';
          text: string;
        }>
      ).map((item, idx) => ({
        id: `grp-msg-${Date.now()}-${idx}`,
        speakerId: item.speakerId,
        speakerName: item.speakerName,
        speakerRole: item.speakerRole,
        text: item.text,
        timestampISO: new Date().toISOString(),
        source,
      }));

      setTurns((prev) => [...prev, ...newMessages]);
      if (newMessages.length > 0) {
        setActiveSpeakerId(newMessages[newMessages.length - 1].speakerId);
      }
    } catch {
      setTurnError({
        text: 'Network error while generating teammate responses. You can retry Live Gemini or use Offline Fallback.',
        canUseFallback: true,
        pendingAction: options.simulateOnly ? 'simulate' : 'submit',
        pendingText: combinedText,
      });
    } finally {
      setTurnLoading(false);
    }
  };

  const handleFinishAndAssess = async (useFallback = false) => {
    if (assessLoading || turnLoading) return;

    const userTurnsCount = turns.filter((t) => t.speakerRole === 'you').length;
    if (userTurnsCount === 0) {
      setAssessError({
        text: 'Share at least one speaking turn of your own before requesting Group AI Assessment.',
        canUseFallback: false,
      });
      return;
    }

    setAssessError(null);
    setAssessLoading(true);

    try {
      const response = await fetch('/api/group/assess', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: roomTopic.title,
          participants: roomTeammates.map((t) => ({ id: t.id, name: t.name })),
          turns: turns.map((t) => ({
            speakerName: t.speakerName,
            speakerRole: t.speakerRole,
            text: t.text,
          })),
          useFallback,
        }),
      });

      let data: Record<string, unknown> | null = null;
      try {
        data = (await response.json()) as Record<string, unknown>;
      } catch {
        data = null;
      }

      if (!response.ok || !data || typeof data.contributionScore !== 'number') {
        const msg =
          data && typeof data.error === 'string'
            ? data.error
            : 'Unable to complete Group AI Assessment right now.';
        setAssessError({
          text: msg,
          canUseFallback: data?.canUseFallback !== false && response.status !== 400,
        });
        return;
      }

      const assessment: GroupAssessment = {
        contributionScore: Number(data.contributionScore) || 75,
        collaborativeScore: Number(data.collaborativeScore) || 75,
        overallGroupScore: Number(data.overallGroupScore) || 75,
        proficiencyLevel:
          typeof data.proficiencyLevel === 'string'
            ? data.proficiencyLevel
            : 'CEFR B2 · MUET Band 4',
        summary:
          typeof data.summary === 'string'
            ? data.summary
            : 'Solid collaborative participation across the group discussion.',
        groupHighlights: Array.isArray(data.groupHighlights)
          ? data.groupHighlights.map(String)
          : [],
        actionableTips: Array.isArray(data.actionableTips)
          ? data.actionableTips.map(String)
          : [],
        source: data.source === 'fallback' || data.fallbackMode ? 'fallback' : 'gemini',
      };

      setRoomAssessment(assessment);

      const sessionRecord: GroupSessionRecord = {
        id: `grp-sess-${Date.now()}`,
        topic: roomTopic.title,
        category: roomTopic.category,
        createdAtISO: turns[0]?.timestampISO ?? new Date().toISOString(),
        completedAtISO: new Date().toISOString(),
        participants: [
          { id: userBuddyId, name: `${userName} (You)` },
          ...roomTeammates.map((tm) => ({ id: tm.id, name: tm.name })),
        ],
        turns,
        assessment,
      };
      onSaveGroupSession(sessionRecord);
    } catch {
      setAssessError({
        text: 'Network error while evaluating group discussion. Please retry or use Offline Fallback.',
        canUseFallback: true,
      });
    } finally {
      setAssessLoading(false);
    }
  };

  const addedBuddyIds = useMemo(
    () => new Set(buddies.map((b) => b.id.toUpperCase())),
    [buddies]
  );

  if (isLiveFirebaseStudent && session && userStats) {
    return (
      <LiveGroupRoomsPanel
        session={session}
        myPublicProfile={myPublicProfile}
        friendships={friendships}
        blocks={blocks}
        incomingRoomInvitations={incomingRoomInvitations}
        outgoingRoomInvites={outgoingRoomInvites}
        rooms={rooms}
        firestoreGroupSessions={firestoreGroupSessions}
        firestoreGroupAttempts={firestoreGroupAttempts}
        userStats={userStats}
        initialRoomIdToOpen={initialRoomIdToOpen}
        onClearInitialRoomId={onClearInitialRoomId}
        onNavigate={onNavigate}
      />
    );
  }

  // Active Group Speaking Room View (Demo Preview Only)
  if (roomActive) {
    const userTurnCount = turns.filter((t) => t.speakerRole === 'you').length;

    return (
      <div className="space-y-5">
        {/* Room Header */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Group Lobby
              </button>
              <span aria-hidden="true">·</span>
              <span>{roomTopic.category}</span>
              <span aria-hidden="true">·</span>
              <span>MUET Collaborative Discussion</span>
            </div>
            <h1 className="text-xl font-display font-bold text-slate-900">
              {roomTopic.title}
            </h1>
            <p className="text-xs text-slate-600 mt-1">{roomTopic.prompt}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={assessLoading || turnLoading || Boolean(roomAssessment)}
              onClick={() => void handleFinishAndAssess(false)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              {assessLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Award className="w-4 h-4" />
              )}
              {roomAssessment ? 'Feedback Generated' : 'Finish & Get Group Feedback'}
            </button>
          </div>
        </div>

        {/* Participant Cards with Active Speaker Rings */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {/* You */}
          <div
            className={`bg-white rounded-2xl p-4 border transition-all ${
              activeSpeakerId === 'you'
                ? 'border-[#10B981] ring-2 ring-[#10B981]/35 shadow-sm'
                : 'border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="w-8 h-8 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold flex items-center justify-center">
                YOU
              </span>
              <span
                className={`text-[11px] font-semibold ${
                  activeSpeakerId === 'you' ? 'text-[#10B981]' : 'text-slate-400'
                }`}
              >
                {activeSpeakerId === 'you' ? 'Speaking turn' : 'Ready'}
              </span>
            </div>
            <div className="text-sm font-semibold text-slate-900 truncate">{userName}</div>
            <div className="text-[11px] font-mono text-slate-500">{userBuddyId}</div>
          </div>

          {/* Selected Teammates */}
          {roomTeammates.map((tm) => {
            const isSpeaking = activeSpeakerId === tm.id;
            return (
              <div
                key={tm.id}
                className={`bg-white rounded-2xl p-4 border transition-all ${
                  isSpeaking
                    ? 'border-[#1E3A8A] ring-2 ring-[#1E3A8A]/30 shadow-sm'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="w-8 h-8 rounded-xl bg-[#ECFDF5] text-[#1E3A8A] border border-[#A7F3D0] text-xs font-bold flex items-center justify-center">
                    {tm.name
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      isSpeaking ? 'text-[#1E3A8A]' : 'text-emerald-600'
                    }`}
                  >
                    {isSpeaking ? 'Active' : tm.status}
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-900 truncate">{tm.name}</div>
                <div className="text-[11px] font-mono text-slate-500">{tm.id}</div>
              </div>
            );
          })}

          {/* AI Moderator */}
          <div
            className={`bg-white rounded-2xl p-4 border transition-all ${
              activeSpeakerId === 'moderator'
                ? 'border-[#10B981] ring-2 ring-[#10B981]/35 shadow-sm'
                : 'border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="w-8 h-8 rounded-xl bg-[#1E3A8A] text-[#A7F3D0] flex items-center justify-center">
                <Bot className="w-4 h-4" />
              </span>
              <span
                className={`text-[11px] font-semibold ${
                  activeSpeakerId === 'moderator' ? 'text-[#10B981]' : 'text-slate-500'
                }`}
              >
                {activeSpeakerId === 'moderator' ? 'Moderating' : 'Facilitator'}
              </span>
            </div>
            <div className="text-sm font-semibold text-slate-900 truncate">
              AI Moderator
            </div>
            <div className="text-[11px] text-slate-500">SpeakBuddy Coach</div>
          </div>
        </div>

        {/* Assessment Error Banner */}
        {assessError && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-xs text-red-900 space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{assessError.text}</span>
            </div>
            {assessError.canUseFallback && (
              <div className="flex flex-wrap gap-2 pl-6">
                <button
                  type="button"
                  disabled={assessLoading}
                  onClick={() => void handleFinishAndAssess(false)}
                  className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] text-white font-semibold hover:bg-[#172554]"
                >
                  Retry Live Gemini
                </button>
                <button
                  type="button"
                  disabled={assessLoading}
                  onClick={() => void handleFinishAndAssess(true)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-800 font-semibold hover:bg-slate-50"
                >
                  Use Offline Fallback Assessment
                </button>
              </div>
            )}
          </div>
        )}

        {/* Completed Group Assessment Result Card */}
        {roomAssessment && (
          <div className="bg-white rounded-2xl border-2 border-[#10B981] p-6 space-y-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="text-xs font-semibold text-[#10B981] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Group Speaking Session Saved ·{' '}
                  {roomAssessment.source === 'fallback'
                    ? 'Simulated Offline Fallback'
                    : 'Live Gemini AI Assessment'}
                </div>
                <h2 className="text-xl font-display font-bold text-slate-900 mt-1">
                  Group AI Assessment & Summary
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {roomAssessment.proficiencyLevel}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <div className="px-4 py-2 rounded-xl bg-[#F4F8FD] border border-blue-100 text-center">
                  <div className="text-[11px] text-slate-500">Group Overall</div>
                  <div className="text-2xl font-display font-bold text-[#1E3A8A] tabular-nums">
                    {roomAssessment.overallGroupScore}
                    <span className="text-xs font-normal text-slate-400">/100</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[#F4F8FD] border border-blue-100">
                <div className="text-xs text-slate-600">
                  Individual Contribution & Turn-Taking Score
                </div>
                <div className="text-2xl font-display font-bold text-[#1E3A8A] mt-1 tabular-nums">
                  {roomAssessment.contributionScore}{' '}
                  <span className="text-xs font-normal text-slate-400">/ 100</span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0]">
                <div className="text-xs text-emerald-900">
                  Collaborative Communication Score
                </div>
                <div className="text-2xl font-display font-bold text-emerald-950 mt-1 tabular-nums">
                  {roomAssessment.collaborativeScore}{' '}
                  <span className="text-xs font-normal text-emerald-700">/ 100</span>
                </div>
              </div>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">{roomAssessment.summary}</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-slate-200">
                <h3 className="text-xs font-semibold text-slate-900 mb-2">
                  Group Highlights
                </h3>
                <ul className="space-y-1.5">
                  {roomAssessment.groupHighlights.map((item, i) => (
                    <li key={i} className="text-xs text-slate-700 flex items-start gap-2">
                      <span className="text-[#10B981] font-bold">·</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-xl border border-slate-200">
                <h3 className="text-xs font-semibold text-slate-900 mb-2">
                  Actionable Tips for Next Discussion
                </h3>
                <ul className="space-y-1.5">
                  {roomAssessment.actionableTips.map((tip, i) => (
                    <li key={i} className="text-xs text-slate-700 flex items-start gap-2">
                      <span className="text-[#1E3A8A] font-bold">·</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-xs font-semibold transition-colors"
              >
                Return to Group Lobby
              </button>
            </div>
          </div>
        )}

        {/* Main Room Workspace: Discussion Feed + Turn Composer */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 flex flex-col h-[540px]">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-700">
                Live Discussion Transcript · {turns.length} turns ({userTurnCount} by you)
              </div>
              <button
                type="button"
                disabled={turnLoading || assessLoading || Boolean(roomAssessment)}
                onClick={() => void executeGroupTurn({ simulateOnly: true })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#ECFDF5] hover:bg-[#D1FAE5] disabled:opacity-50 border border-[#A7F3D0] text-emerald-950 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#10B981]" />
                Simulate Teammate Turn
              </button>
            </div>

            {/* Turns Feed */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {turns.map((turn) => {
                const isYou = turn.speakerRole === 'you';
                const isMod = turn.speakerRole === 'moderator';
                return (
                  <div
                    key={turn.id}
                    className={`flex flex-col ${isYou ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        isYou
                          ? 'bg-[#1E3A8A] text-white'
                          : isMod
                            ? 'bg-[#ECFDF5] border border-[#A7F3D0] text-emerald-950'
                            : 'bg-[#F4F8FD] border border-blue-100 text-slate-800'
                      }`}
                    >
                      <div
                        className={`text-[11px] font-semibold mb-1 ${
                          isYou
                            ? 'text-[#A7F3D0]'
                            : isMod
                              ? 'text-emerald-800'
                              : 'text-[#1E3A8A]'
                        }`}
                      >
                        {turn.speakerName}
                      </div>
                      <p>{turn.text}</p>
                    </div>
                    <div className="mt-1 px-1 text-[11px] text-slate-400">
                      {formatTimeShort(turn.timestampISO)}
                      {turn.source && (
                        <span>
                          {' '}
                          · {turn.source === 'fallback' ? 'Simulated Offline Fallback' : 'Live Gemini AI'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

              {turnLoading && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1E3A8A]" />
                  <span>Teammates are listening and formulating responses...</span>
                </div>
              )}

              <div ref={feedEndRef} />
            </div>

            {/* Turn Composer */}
            <div className="p-4 border-t border-slate-100 space-y-2.5">
              {micWarning && (
                <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{micWarning}</span>
                </div>
              )}

              {turnError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{turnError.text}</span>
                  </div>
                  {turnError.canUseFallback && (
                    <div className="flex flex-wrap gap-2 pl-6">
                      <button
                        type="button"
                        disabled={turnLoading}
                        onClick={() =>
                          void executeGroupTurn({
                            simulateOnly: turnError.pendingAction === 'simulate',
                            overrideText: turnError.pendingText || undefined,
                            useFallback: false,
                          })
                        }
                        className="px-3 py-1 rounded-lg bg-[#1E3A8A] text-white font-semibold hover:bg-[#172554]"
                      >
                        Retry Live Gemini
                      </button>
                      <button
                        type="button"
                        disabled={turnLoading}
                        onClick={() =>
                          void executeGroupTurn({
                            simulateOnly: turnError.pendingAction === 'simulate',
                            overrideText: turnError.pendingText || undefined,
                            useFallback: true,
                          })
                        }
                        className="px-3 py-1 rounded-lg bg-white border border-slate-300 text-slate-800 font-semibold hover:bg-slate-50"
                      >
                        Use Offline Fallback
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-end gap-2">
                <button
                  type="button"
                  disabled={turnLoading || Boolean(roomAssessment)}
                  onClick={toggleMicTurn}
                  title={speechSupported ? 'Speak your turn' : 'Voice capture unavailable'}
                  className={`p-3 rounded-xl border transition-colors shrink-0 disabled:opacity-50 ${
                    isRecording
                      ? 'bg-red-600 border-red-600 text-white animate-pulse'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>

                <textarea
                  rows={2}
                  disabled={turnLoading || Boolean(roomAssessment)}
                  value={
                    interimText
                      ? `${turnDraft}${turnDraft ? ' ' : ''}${interimText}`
                      : turnDraft
                  }
                  onChange={(e) => {
                    setInterimText('');
                    setTurnDraft(e.target.value);
                  }}
                  placeholder={
                    roomAssessment
                      ? 'Session completed. View your Group AI Assessment above.'
                      : 'Speak with mic or type your contribution (e.g., "Building on Alex’s point, I think...")'
                  }
                  className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#1E3A8A] disabled:bg-slate-50 resize-none"
                />

                <button
                  type="button"
                  disabled={
                    turnLoading ||
                    assessLoading ||
                    Boolean(roomAssessment) ||
                    !(turnDraft.trim() || interimText.trim())
                  }
                  onClick={() => void executeGroupTurn({ simulateOnly: false })}
                  className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  {turnLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  Submit Turn
                </button>
              </div>
            </div>
          </div>

          {/* Right Sidebar: Discussion Angles & MUET Phrases */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-display font-bold text-slate-900">
                Key Discussion Angles
              </h3>
              <ul className="space-y-2">
                {roomTopic.angles.map((angle, i) => (
                  <li
                    key={i}
                    className="p-2.5 rounded-xl bg-[#F4F8FD] border border-blue-100 text-xs text-slate-700"
                  >
                    {angle}
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-display font-bold text-slate-900">
                Quick Collaborative Starters
              </h3>
              <p className="text-xs text-slate-500">
                Click a starter phrase to add it to your turn box:
              </p>
              <div className="space-y-2">
                {[
                  'Building on your point, I also believe that...',
                  'That is a valid concern; however, another angle to consider is...',
                  'To reach a practical consensus for students, perhaps we could...',
                ].map((starter, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={Boolean(roomAssessment)}
                    onClick={() =>
                      setTurnDraft((prev) => (prev ? `${prev.trim()} ${starter}` : starter))
                    }
                    className="w-full text-left p-2.5 rounded-xl border border-slate-200 hover:border-[#1E3A8A] hover:bg-[#F4F8FD] text-xs text-slate-700 transition-colors disabled:opacity-50"
                  >
                    “{starter}”
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Group Speaking Lobby View
  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500 mb-1">
            Demo Group Practice Preview · Never speak alone.
          </div>
          <h1 className="text-2xl font-display font-bold text-slate-900 flex items-center gap-2.5">
            <UsersRound className="w-6 h-6 text-[#1E3A8A]" />
            Group Speaking & Study Buddies
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Connect with classmates using Buddy IDs and run MUET-style group discussions with AI moderation and collaborative feedback.
          </p>
        </div>

        {/* My Buddy ID Card */}
        <div className="px-4 py-3 rounded-2xl bg-[#F4F8FD] border border-blue-100 flex items-center gap-4 shrink-0">
          <div>
            <div className="text-[11px] font-semibold text-slate-500">My Buddy ID</div>
            <div className="text-lg font-mono font-bold text-[#1E3A8A] tabular-nums">
              {userBuddyId}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyBuddyId()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-[#1E3A8A] text-xs font-semibold text-[#1E3A8A] transition-colors whitespace-nowrap"
          >
            {copiedId ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#10B981]" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main 2-Column Lobby Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Friends & Study Buddies Panel */}
        <div className="lg:col-span-5 space-y-6">
          {/* Add Friend + Saved Study Buddies */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div>
              <h2 className="text-base font-display font-bold text-slate-900">
                Friends & Study Buddies
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Add classmates by Buddy ID (e.g. SB-4821), name, or email.
              </p>
            </div>

            <form onSubmit={handleAddFriendByInput} className="flex gap-2">
              <input
                type="text"
                value={friendInput}
                onChange={(e) => setFriendInput(e.target.value)}
                placeholder="Buddy ID, name, or email..."
                className="flex-1 min-w-0 rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#1E3A8A]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#A7F3D0]" />
                Add Friend
              </button>
            </form>

            {friendNotice && (
              <div
                className={`text-xs px-3 py-2 rounded-xl border ${
                  friendNotice.type === 'error'
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-[#ECFDF5] border-[#A7F3D0] text-emerald-950'
                }`}
              >
                {friendNotice.text}
              </div>
            )}

            {/* Saved Study Buddies List */}
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-2">
                <span>Saved Study Buddies ({buddies.length})</span>
                <span>Select 2–3 for room</span>
              </div>

              {buddies.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center">
                  No buddies added yet. Use “Suggested Classmates” below or enter a Buddy ID above.
                </div>
              ) : (
                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                  {buddies.map((buddy) => {
                    const isSelected = selectedBuddyIds.includes(buddy.id);
                    return (
                      <div
                        key={buddy.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                          isSelected
                            ? 'bg-[#F4F8FD] border-[#1E3A8A]'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleBuddySelection(buddy.id)}
                          className="flex-1 text-left min-w-0"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {buddy.name}
                            </span>
                            <span className="text-[11px] font-mono text-[#1E3A8A]">
                              {buddy.id}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                                buddy.status === 'online'
                                  ? 'bg-[#ECFDF5] text-emerald-800'
                                  : 'bg-blue-50 text-[#1E3A8A]'
                              }`}
                            >
                              {buddy.status}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {isSelected ? 'Selected for group room' : 'Click to select for room'}
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveBuddy(buddy.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                          aria-label={`Remove ${buddy.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Suggested Classmates Quick-Add */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
            <div>
              <h3 className="text-sm font-display font-bold text-slate-900">
                Suggested Classmates
              </h3>
              <p className="text-xs text-slate-500">
                One-click add peers ready for MUET group practice
              </p>
            </div>

            <div className="space-y-2">
              {SUGGESTED_CLASSMATES.map((peer) => {
                const alreadyAdded = addedBuddyIds.has(peer.id.toUpperCase());
                return (
                  <div
                    key={peer.id}
                    className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {peer.name}
                        </span>
                        <span className="text-xs font-mono text-slate-500">
                          ({peer.id})
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                            peer.status === 'online'
                              ? 'bg-[#ECFDF5] text-emerald-800'
                              : 'bg-blue-50 text-[#1E3A8A]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              peer.status === 'online' ? 'bg-[#10B981]' : 'bg-[#1E3A8A]'
                            }`}
                          />
                          {peer.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {peer.specialty}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => handleQuickAddSuggested(peer)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        alreadyAdded
                          ? 'bg-slate-100 text-slate-500 cursor-default'
                          : 'bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-emerald-950'
                      }`}
                    >
                      {alreadyAdded ? 'Added' : '+ Add'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Create Group Room Setup + Past Group Sessions */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-display font-bold text-slate-900">
                  Create Group Room
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select 2–3 Study Buddies and pick a MUET-style collaborative topic.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRandomTopic}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-emerald-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Shuffle className="w-3.5 h-3.5 text-[#10B981]" />
                Random Group Topic
              </button>
            </div>

            {/* Selected Friends Chips */}
            <div className="p-4 rounded-xl bg-[#F4F8FD] border border-blue-100 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Selected Teammates ({selectedBuddyIds.length} / 3)</span>
                <span className="text-slate-500">Minimum 2 required</span>
              </div>
              {selectedBuddyIds.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Add and select 2–3 friends from the Study Buddies panel on the left.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {buddies
                    .filter((b) => selectedBuddyIds.includes(b.id))
                    .map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => toggleBuddySelection(b.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#1E3A8A]/30 text-xs font-semibold text-[#1E3A8A]"
                      >
                        <span>
                          {b.name} ({b.id})
                        </span>
                        <X className="w-3 h-3 text-slate-400" />
                      </button>
                    ))}
                </div>
              )}
            </div>

            {/* Group Discussion Topics */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Select Group Discussion Topic
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {GROUP_DISCUSSION_TOPICS.map((topic) => {
                  const active = topic.id === selectedTopicId;
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => setSelectedTopicId(topic.id)}
                      className={`text-left p-3.5 rounded-xl border transition-colors ${
                        active
                          ? 'bg-[#F4F8FD] border-[#1E3A8A]'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-[11px] text-slate-500 mb-0.5">
                        {topic.category}
                      </div>
                      <div
                        className={`text-sm font-semibold ${
                          active ? 'text-[#1E3A8A]' : 'text-slate-900'
                        }`}
                      >
                        {topic.title}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Topic Prompt Preview */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
              <div className="text-xs font-semibold text-slate-700 mb-1">
                Room Prompt Preview
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {selectedTopic.prompt}
              </p>
            </div>

            {/* Launch Button */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="text-xs text-slate-500">
                Includes SpeakBuddy AI Moderator + collaborative group evaluation.
              </div>
              <button
                type="button"
                disabled={selectedBuddyIds.length < 2}
                onClick={handleLaunchRoom}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-45 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4 text-[#A7F3D0]" />
                Launch Group Room
              </button>
            </div>
          </div>

          {/* Completed Group Sessions History */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-[#1E3A8A]" />
                  Completed Group Sessions
                </h3>
                <p className="text-xs text-slate-500">
                  Saved collaborative discussions and AI feedback scores
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {groupSessions.length} saved
              </span>
            </div>

            {groupSessions.length === 0 ? (
              <div className="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                <MessageSquarePlus className="w-5 h-5 text-slate-400 mx-auto mb-1.5" />
                Launch a Group Speaking Room and click “Finish & Get Group Feedback” to save your first collaborative session.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {groupSessions.map((sess) => (
                  <button
                    key={sess.id}
                    type="button"
                    onClick={() => setInspectedSession(sess)}
                    className="w-full py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4 text-left hover:bg-[#F4F8FD] px-2 rounded-xl transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500">
                        {sess.category} · {formatShortDate(sess.completedAtISO)} ·{' '}
                        {sess.participants.map((p) => p.name.split(' ')[0]).join(', ')}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                        {sess.topic}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-mono font-bold text-[#1E3A8A] tabular-nums">
                        {sess.assessment.overallGroupScore}/100
                      </div>
                      <div className="text-[11px] text-emerald-700">
                        Collab {sess.assessment.collaborativeScore}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Saved Group Session Inspection Modal */}
      {inspectedSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <div className="text-xs text-slate-500">
                  {inspectedSession.category} ·{' '}
                  {formatShortDate(inspectedSession.completedAtISO)} ·{' '}
                  {inspectedSession.assessment.proficiencyLevel}
                </div>
                <h3 className="text-lg font-display font-bold text-slate-900">
                  {inspectedSession.topic}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedSession(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Close group session details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-xl bg-[#F4F8FD] border border-blue-100">
                  <div className="text-xs text-slate-500">Group Overall</div>
                  <div className="text-xl font-display font-bold text-[#1E3A8A] tabular-nums">
                    {inspectedSession.assessment.overallGroupScore}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F4F8FD] border border-blue-100">
                  <div className="text-xs text-slate-500">Contribution</div>
                  <div className="text-xl font-display font-bold text-[#1E3A8A] tabular-nums">
                    {inspectedSession.assessment.contributionScore}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0]">
                  <div className="text-xs text-emerald-800">Collaboration</div>
                  <div className="text-xl font-display font-bold text-emerald-950 tabular-nums">
                    {inspectedSession.assessment.collaborativeScore}
                  </div>
                </div>
              </div>

              <p className="text-sm text-slate-700">
                {inspectedSession.assessment.summary}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl border border-slate-200">
                  <div className="text-xs font-semibold text-slate-900 mb-2">
                    Group Highlights
                  </div>
                  <ul className="space-y-1">
                    {inspectedSession.assessment.groupHighlights.map((h, i) => (
                      <li key={i} className="text-xs text-slate-600">
                        · {h}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200">
                  <div className="text-xs font-semibold text-slate-900 mb-2">
                    Actionable Tips
                  </div>
                  <ul className="space-y-1">
                    {inspectedSession.assessment.actionableTips.map((t, i) => (
                      <li key={i} className="text-xs text-slate-600">
                        · {t}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-900 mb-2">
                  Discussion Transcript ({inspectedSession.turns.length} turns)
                </div>
                <div className="space-y-2">
                  {inspectedSession.turns.map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                    >
                      <span className="font-semibold text-[#1E3A8A]">
                        {t.speakerName}:{' '}
                      </span>
                      <span className="text-slate-700">{t.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
