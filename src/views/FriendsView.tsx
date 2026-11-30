import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  Users,
  Mail,
  Copy,
  Check,
  X,
  UserCheck,
  UserMinus,
  ShieldBan,
  Flag,
  Sparkles,
  Eye,
  UsersRound,
  Loader2,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Unlock,
  Trophy,
} from 'lucide-react';
import {
  AppView,
  BlockRecord,
  EncouragementMessageRecord,
  FriendRequestRecord,
  FriendshipRecord,
  LeaderboardEntry,
  PracticeAttempt,
  RoomInvitationRecord,
  StudentPublicProfile,
  UserSession,
} from '../types';
import { AvatarBadge } from '../components/AvatarBadge';
import { LeaderboardPanel } from '../components/LeaderboardPanel';
import { formatShortDate } from '../utils/storage';
import {
  acceptFriendRequest,
  blockStudent,
  cancelFriendRequest,
  declineFriendRequest,
  extractFriendInfo,
  fetchFriendPublicProfile,
  markEncouragementRead,
  removeFriend,
  reportStudent,
  respondToRoomInvitation,
  searchStudentByExactId,
  sendEncouragementOrPracticeInvite,
  sendFriendRequest,
  StudentSearchResult,
  unblockStudent,
} from '../services/friendsService';

interface FriendsViewProps {
  session: UserSession;
  myPublicProfile: StudentPublicProfile | null;
  friendships: FriendshipRecord[];
  incomingRequests: FriendRequestRecord[];
  outgoingRequests: FriendRequestRecord[];
  blocks: BlockRecord[];
  incomingEncouragements: EncouragementMessageRecord[];
  sentEncouragements: EncouragementMessageRecord[];
  roomInvitations: RoomInvitationRecord[];
  socialSyncError: string | null;
  attempts: PracticeAttempt[];
  leaderboardPeers: LeaderboardEntry[];
  leaderboardOptIn: boolean;
  onToggleLeaderboardOptIn: (val: boolean) => void;
  onAcceptRoomInvite?: (inv: RoomInvitationRecord) => Promise<void>;
  onNavigate: (view: AppView) => void;
}

type FriendsTab = 'friends' | 'requests' | 'find' | 'leaderboard';

const REPORT_REASONS = [
  'Spam or unwanted requests',
  'Inappropriate language',
  'Harassment or bullying',
  'Impersonation or misleading profile',
  'Other safety concern',
];

const QUICK_REACTIONS = [
  { emoji: '👏', label: 'Great job!' },
  { emoji: '🔥', label: 'Keep that streak going!' },
  { emoji: '🎯', label: 'Ready for a MUET practice?' },
  { emoji: '✨', label: 'You sounded super confident!' },
];

export const FriendsView: React.FC<FriendsViewProps> = ({
  session,
  myPublicProfile,
  friendships,
  incomingRequests,
  outgoingRequests,
  blocks,
  incomingEncouragements,
  sentEncouragements,
  roomInvitations,
  socialSyncError,
  attempts,
  leaderboardPeers,
  leaderboardOptIn,
  onToggleLeaderboardOptIn,
  onAcceptRoomInvite,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<FriendsTab>('friends');
  const [copiedId, setCopiedId] = useState(false);

  // Exact Student ID Search state
  const [searchInput, setSearchInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<StudentSearchResult | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Friend confirmation / modals
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);
  const [confirmBlockUid, setConfirmBlockUid] = useState<string | null>(null);

  const [viewedFriendProfile, setViewedFriendProfile] =
    useState<StudentPublicProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const [encourageTarget, setEncourageTarget] = useState<{
    uid: string;
    studentId: string;
    displayName: string;
  } | null>(null);
  const [encourageType, setEncourageType] = useState<
    'encouragement' | 'practice_invite'
  >('encouragement');
  const [encourageEmoji, setEncourageEmoji] = useState('👏');
  const [encourageText, setEncourageText] = useState('');
  const [sendingEncourage, setSendingEncourage] = useState(false);
  const [encourageError, setEncourageError] = useState<string | null>(null);

  const [reportTarget, setReportTarget] = useState<{
    uid: string;
    studentId: string;
    displayName: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const isFirebaseStudent = !session.isDemo && Boolean(session.uid);
  const myUid = session.uid ?? '';

  const effectiveMyProfile: StudentPublicProfile = useMemo(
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

  const pendingIncoming = useMemo(
    () => incomingRequests.filter((r) => r.status === 'pending'),
    [incomingRequests]
  );
  const pendingOutgoing = useMemo(
    () => outgoingRequests.filter((r) => r.status === 'pending'),
    [outgoingRequests]
  );
  const pendingRoomInvites = useMemo(
    () => roomInvitations.filter((inv) => inv.status === 'pending'),
    [roomInvitations]
  );

  const friends = useMemo(() => {
    return friendships
      .map((f) => ({
        friendshipId: f.id,
        connectedAtISO: f.createdAtISO,
        friend: extractFriendInfo(f, myUid),
      }))
      .filter(
        (
          item
        ): item is {
          friendshipId: string;
          connectedAtISO: string;
          friend: NonNullable<ReturnType<typeof extractFriendInfo>>;
        } => item.friend !== null
      );
  }, [friendships, myUid]);

  const showToast = (msg: string) => {
    setBannerError(null);
    setBannerSuccess(msg);
    window.setTimeout(() => setBannerSuccess(null), 3500);
  };

  const handleCopyId = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(session.id);
      }
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseStudent || searching) return;
    setSearchError(null);
    setBannerError(null);
    setSearchResult(null);
    setSearching(true);
    try {
      const res = await searchStudentByExactId({
        studentIdInput: searchInput,
        myUid,
        friendships,
        incomingRequests: pendingIncoming,
        outgoingRequests: pendingOutgoing,
        blocks,
      });
      setSearchResult(res);
    } catch (err) {
      setSearchError(
        err instanceof Error
          ? err.message
          : 'Unable to look up that Student ID right now.'
      );
    } finally {
      setSearching(false);
    }
  };

  const handleSendFriendRequest = async (target: StudentPublicProfile) => {
    if (!isFirebaseStudent || actionBusyId) return;
    setActionBusyId(`send_${target.uid}`);
    setBannerError(null);
    try {
      const outcome = await sendFriendRequest({
        myProfile: effectiveMyProfile,
        targetProfile: target,
        existingIncoming: pendingIncoming,
        existingOutgoing: pendingOutgoing,
      });
      if (outcome === 'accepted_mutual') {
        showToast(`You and ${target.displayName} are now friends!`);
      } else {
        showToast(`Friend request sent to ${target.displayName} (${target.studentId}).`);
      }
      setSearchResult(null);
      setSearchInput('');
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to send friend request.'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleAcceptRequest = async (req: FriendRequestRecord) => {
    if (!isFirebaseStudent || actionBusyId) return;
    setActionBusyId(`accept_${req.id}`);
    setBannerError(null);
    try {
      await acceptFriendRequest(req.id, effectiveMyProfile);
      showToast(`Accepted friend request from ${req.fromName}.`);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to accept friend request.'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeclineRequest = async (req: FriendRequestRecord) => {
    if (!isFirebaseStudent || actionBusyId) return;
    setActionBusyId(`decline_${req.id}`);
    setBannerError(null);
    try {
      await declineFriendRequest(req.id);
      showToast(`Declined friend request from ${req.fromName}.`);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to decline friend request.'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleCancelRequest = async (req: FriendRequestRecord) => {
    if (!isFirebaseStudent || actionBusyId) return;
    setActionBusyId(`cancel_${req.id}`);
    setBannerError(null);
    try {
      await cancelFriendRequest(req.id);
      showToast(`Cancelled outgoing request to ${req.toName}.`);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to cancel friend request.'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRemoveFriend = async (friendUid: string, friendName: string) => {
    if (!isFirebaseStudent || actionBusyId) return;
    setActionBusyId(`remove_${friendUid}`);
    setBannerError(null);
    try {
      await removeFriend(myUid, friendUid);
      setConfirmRemoveUid(null);
      showToast(`Removed ${friendName} from your Friends list.`);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to remove friend.'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleBlockUser = async (target: {
    uid: string;
    studentId: string;
    displayName: string;
  }) => {
    if (!isFirebaseStudent || actionBusyId) return;
    setActionBusyId(`block_${target.uid}`);
    setBannerError(null);
    try {
      await blockStudent({ myUid, target });
      setConfirmBlockUid(null);
      setSearchResult(null);
      showToast(`Blocked ${target.displayName} (${target.studentId}).`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to block user.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleUnblockUser = async (block: BlockRecord) => {
    if (!isFirebaseStudent || actionBusyId) return;
    setActionBusyId(`unblock_${block.blockedUid}`);
    setBannerError(null);
    try {
      await unblockStudent(myUid, block.blockedUid);
      showToast(`Unblocked ${block.blockedName} (${block.blockedStudentId}).`);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to unblock user.'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleOpenFriendProfile = async (friend: {
    uid: string;
    studentId: string;
    displayName: string;
    avatarId: StudentPublicProfile['avatarId'];
    availability: StudentPublicProfile['availability'];
  }) => {
    setViewedFriendProfile({
      uid: friend.uid,
      studentId: friend.studentId,
      displayName: friend.displayName,
      avatarId: friend.avatarId,
      availability: friend.availability,
      role: 'student',
    });
    setLoadingProfile(true);
    try {
      const fresh = await fetchFriendPublicProfile(friend.uid);
      if (fresh) {
        setViewedFriendProfile(fresh);
      }
    } catch {
      // Keep snapshot fallback cleanly
    } finally {
      setLoadingProfile(false);
    }
  };

  const handleSendEncouragement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!encourageTarget || sendingEncourage) return;
    setSendingEncourage(true);
    setEncourageError(null);
    try {
      await sendEncouragementOrPracticeInvite({
        myProfile: effectiveMyProfile,
        friend: encourageTarget,
        type: encourageType,
        emoji: encourageEmoji,
        text: encourageText,
      });
      const label =
        encourageType === 'practice_invite'
          ? 'Practice invitation sent!'
          : 'Encouragement sent!';
      setEncourageTarget(null);
      setEncourageText('');
      showToast(`${label} (${encourageTarget.displayName})`);
    } catch (err) {
      setEncourageError(
        err instanceof Error ? err.message : 'Failed to send message.'
      );
    } finally {
      setSendingEncourage(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || submittingReport) return;
    setSubmittingReport(true);
    setReportError(null);
    try {
      await reportStudent({
        myUid,
        targetUid: reportTarget.uid,
        targetStudentId: reportTarget.studentId,
        reason: reportReason,
        details: reportDetails,
      });
      setReportTarget(null);
      setReportDetails('');
      showToast('Safety report submitted. Thank you for keeping SpeakBuddy respectful.');
    } catch (err) {
      setReportError(
        err instanceof Error ? err.message : 'Failed to submit safety report.'
      );
    } finally {
      setSubmittingReport(false);
    }
  };

  const totalPendingNotifications = pendingIncoming.length + pendingRoomInvites.length;

  const tabs: Array<{
    id: FriendsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    {
      id: 'friends',
      label: 'My Friends',
      icon: Users,
      badge: isFirebaseStudent && friends.length > 0 ? friends.length : undefined,
    },
    {
      id: 'requests',
      label: 'Friend Requests',
      icon: UserPlus,
      badge:
        isFirebaseStudent && totalPendingNotifications > 0
          ? totalPendingNotifications
          : undefined,
    },
    {
      id: 'find',
      label: 'Find Friends',
      icon: Search,
    },
    {
      id: 'leaderboard',
      label: 'Leaderboard',
      icon: Trophy,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner with Copyable Student ID */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#10B981] mb-1">
            Social MUET Network · Never speak alone.
          </div>
          <h1 className="text-2xl font-display font-bold text-slate-900">
            Friends & Leaderboard
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isFirebaseStudent
              ? 'Connect with classmates using exact Student IDs, review invitations, and check speaking standings.'
              : 'Demo Mode keeps social connections separate while letting you preview the Demo Leaderboard.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="px-3 py-2 rounded-xl bg-[#F4F8FD] border border-blue-100 text-xs font-mono font-semibold text-[#1E3A8A]">
            My ID: {session.id}
          </span>
          <button
            type="button"
            onClick={() => void handleCopyId()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:border-[#1E3A8A] bg-white text-xs font-semibold text-slate-700 transition-colors"
          >
            {copiedId ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#10B981]" />
                <span className="text-[#10B981]">Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#1E3A8A]" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 4 Primary Friends Sections / Tabs */}
      <div
        className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-slate-200"
        role="tablist"
        aria-label="Friends sections"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 min-w-[130px] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#1E3A8A] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active ? 'text-[#A7F3D0]' : 'text-slate-400'
                }`}
              />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold tabular-nums ${
                    active
                      ? 'bg-[#10B981] text-white'
                      : 'bg-[#ECFDF5] text-emerald-900'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Sync / Status Notifications */}
      {isFirebaseStudent && socialSyncError && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{socialSyncError}</span>
        </div>
      )}
      {bannerError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-center justify-between gap-2">
          <span>{bannerError}</span>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            className="text-red-500 hover:text-red-700"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {bannerSuccess && (
        <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-xs font-semibold text-emerald-950 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
          <span>{bannerSuccess}</span>
        </div>
      )}

      {/* Demo Isolation Gate for Social Tabs (Leaderboard remains available & clearly labelled) */}
      {!isFirebaseStudent && activeTab !== 'leaderboard' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
          <ShieldCheck className="w-8 h-8 text-[#1E3A8A] mx-auto" />
          <h2 className="text-lg font-display font-bold text-slate-900">
            Sign in with a Firebase Student Account to Connect with Friends
          </h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            Demo Mode stays completely isolated from live Firestore social data so no fake friends or simulated messages appear. You can still preview the isolated Demo Leaderboard in the Leaderboard tab.
          </p>
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setActiveTab('leaderboard')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-xs font-semibold transition-colors"
            >
              <Trophy className="w-4 h-4 text-[#A7F3D0]" />
              <span>Open Demo Leaderboard</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: MY FRIENDS */}
      {isFirebaseStudent && activeTab === 'friends' && (
        <div className="space-y-6">
          {totalPendingNotifications > 0 && (
            <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-emerald-950">
              <span>
                You have{' '}
                <strong className="font-semibold">
                  {pendingIncoming.length} friend request{pendingIncoming.length === 1 ? '' : 's'}
                </strong>{' '}
                and{' '}
                <strong className="font-semibold">
                  {pendingRoomInvites.length} group room invitation{pendingRoomInvites.length === 1 ? '' : 's'}
                </strong>{' '}
                waiting.
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('requests')}
                className="px-3 py-1.5 rounded-lg bg-[#10B981] hover:bg-emerald-600 text-white font-semibold whitespace-nowrap self-start sm:self-auto"
              >
                Review Requests
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Friends List */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#1E3A8A]" />
                  My Friends ({friends.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('find')}
                  className="text-xs font-semibold text-[#1E3A8A] hover:underline"
                >
                  + Find Friends
                </button>
              </div>

              {friends.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#F4F8FD] border border-dashed border-blue-200 text-center space-y-3">
                  <Users className="w-6 h-6 text-[#1E3A8A] mx-auto" />
                  <div className="text-sm font-semibold text-slate-800">
                    No friends connected yet
                  </div>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Search a classmate’s exact Student ID in Find Friends or share your own ID ({session.id}) to build your MUET speaking circle.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('find')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Find Friends by ID</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {friends.map(({ friendshipId, friend }) => (
                    <div
                      key={friendshipId}
                      className="p-4 rounded-2xl border border-slate-200 hover:border-blue-200 transition-colors space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <AvatarBadge
                            name={friend.displayName}
                            avatarId={friend.avatarId}
                            size="md"
                            availability={friend.availability}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 truncate">
                              {friend.displayName}
                            </div>
                            <div className="text-xs text-slate-500 flex items-center gap-2">
                              <span className="font-mono text-[#1E3A8A]">
                                {friend.studentId}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="capitalize">{friend.availability}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleOpenFriendProfile(friend)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-[#1E3A8A] text-xs font-semibold text-slate-700"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#1E3A8A]" />
                            <span>Profile</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEncourageTarget(friend);
                              setEncourageType('encouragement');
                              setEncourageEmoji('👏');
                              setEncourageText('');
                              setEncourageError(null);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-emerald-950 text-xs font-semibold hover:bg-[#D1FAE5]"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-[#10B981]" />
                            <span>Encourage</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEncourageTarget(friend);
                              setEncourageType('practice_invite');
                              setEncourageEmoji('🎯');
                              setEncourageText(
                                'Want to join a MUET Group Speaking session together?'
                              );
                              setEncourageError(null);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#172554]"
                          >
                            <UsersRound className="w-3.5 h-3.5 text-[#A7F3D0]" />
                            <span>Invite</span>
                          </button>
                        </div>
                      </div>

                      {/* Safety & Management Row */}
                      <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => onNavigate('group')}
                          className="text-[#1E3A8A] font-semibold hover:underline"
                        >
                          Open Group Speaking Room →
                        </button>

                        <div className="flex items-center gap-3">
                          {confirmRemoveUid === friend.uid ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="text-slate-600">Remove friend?</span>
                              <button
                                type="button"
                                disabled={Boolean(actionBusyId)}
                                onClick={() =>
                                  void handleRemoveFriend(friend.uid, friend.displayName)
                                }
                                className="text-red-600 font-semibold hover:underline"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveUid(null)}
                                className="text-slate-500 hover:underline"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmRemoveUid(friend.uid);
                                setConfirmBlockUid(null);
                              }}
                              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          )}

                          {confirmBlockUid === friend.uid ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="text-red-600">Block user?</span>
                              <button
                                type="button"
                                disabled={Boolean(actionBusyId)}
                                onClick={() => void handleBlockUser(friend)}
                                className="text-red-700 font-semibold hover:underline"
                              >
                                Block
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmBlockUid(null)}
                                className="text-slate-500 hover:underline"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmBlockUid(friend.uid);
                                setConfirmRemoveUid(null);
                              }}
                              className="inline-flex items-center gap-1 text-slate-500 hover:text-red-600"
                            >
                              <ShieldBan className="w-3.5 h-3.5" />
                              <span>Block</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setReportTarget(friend);
                              setReportReason(REPORT_REASONS[0]);
                              setReportDetails('');
                              setReportError(null);
                            }}
                            className="inline-flex items-center gap-1 text-slate-500 hover:text-amber-700"
                          >
                            <Flag className="w-3.5 h-3.5" />
                            <span>Report</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Encouragements & Practice Notes Feed */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4 h-fit">
              <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                Encouragements & Practice Notes ({incomingEncouragements.length})
              </h2>

              {incomingEncouragements.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No encouragement messages or practice invitations received yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {incomingEncouragements.slice(0, 8).map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                        msg.read
                          ? 'border-slate-200 bg-white'
                          : 'border-blue-200 bg-[#F4F8FD]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <AvatarBadge
                            name={msg.fromName}
                            avatarId={msg.fromAvatarId}
                            size="sm"
                          />
                          <span className="font-semibold text-[#1E3A8A] truncate">
                            {msg.emoji} {msg.fromName} ({msg.fromStudentId})
                          </span>
                          {msg.type === 'practice_invite' && (
                            <span className="px-2 py-0.5 rounded-md bg-[#ECFDF5] text-emerald-900 text-[10px] font-semibold">
                              Practice Invite
                            </span>
                          )}
                        </div>
                        <span className="text-slate-400 shrink-0">
                          {formatShortDate(msg.createdAtISO)}
                        </span>
                      </div>
                      <p className="text-slate-700 text-sm">{msg.text}</p>
                      {!msg.read && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => void markEncouragementRead(msg.id)}
                            className="text-[11px] font-semibold text-[#1E3A8A] hover:underline"
                          >
                            Mark as read
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {sentEncouragements.length > 0 && (
                <div className="pt-3 border-t border-slate-100">
                  <div className="text-[11px] font-semibold text-slate-400 mb-2">
                    Recently Sent ({sentEncouragements.length})
                  </div>
                  <div className="space-y-1.5">
                    {sentEncouragements.slice(0, 3).map((msg) => (
                      <div
                        key={msg.id}
                        className="text-xs text-slate-600 flex items-center justify-between gap-2"
                      >
                        <span className="truncate">
                          {msg.emoji} To <span className="font-mono">{msg.toStudentId}</span>: “{msg.text}”
                        </span>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {formatShortDate(msg.createdAtISO)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FRIEND REQUESTS & ROOM INVITATIONS */}
      {isFirebaseStudent && activeTab === 'requests' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <div>
              <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#10B981]" />
                Incoming Friend Requests ({pendingIncoming.length})
              </h2>
              {pendingIncoming.length === 0 ? (
                <p className="text-xs text-slate-500 mt-2">
                  No incoming friend requests right now.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {pendingIncoming.map((req) => (
                    <div
                      key={req.id}
                      className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-100 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarBadge
                          name={req.fromName}
                          avatarId={req.fromAvatarId}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {req.fromName}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {req.fromStudentId}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={Boolean(actionBusyId)}
                          onClick={() => void handleAcceptRequest(req)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#10B981] hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-semibold"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(actionBusyId)}
                          onClick={() => void handleDeclineRequest(req)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100">
              <h3 className="text-sm font-display font-bold text-slate-900">
                Outgoing Requests ({pendingOutgoing.length})
              </h3>
              {pendingOutgoing.length === 0 ? (
                <p className="text-xs text-slate-500 mt-1.5">
                  No pending sent requests.
                </p>
              ) : (
                <div className="mt-2.5 space-y-2">
                  {pendingOutgoing.map((req) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarBadge
                          name={req.toName}
                          avatarId={req.toAvatarId}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {req.toName}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {req.toStudentId} · Pending
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(actionBusyId)}
                        onClick={() => void handleCancelRequest(req)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-semibold text-slate-600 shrink-0"
                      >
                        Cancel
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4 h-fit">
            <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#10B981]" />
              Group Room Invitations ({pendingRoomInvites.length})
            </h2>
            {pendingRoomInvites.length === 0 ? (
              <p className="text-xs text-slate-500">
                No pending group room invitations right now.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pendingRoomInvites.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-emerald-950 truncate">
                        {inv.topic}
                      </div>
                      <div className="text-[11px] text-emerald-800 mt-0.5">
                        From {inv.fromName} ({inv.fromStudentId}) · Code:{' '}
                        <span className="font-mono font-semibold">{inv.roomCode}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void (onAcceptRoomInvite
                            ? onAcceptRoomInvite(inv)
                            : respondToRoomInvitation(inv.id, 'accepted'))
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-[#10B981] text-white text-xs font-semibold"
                      >
                        Accept & Join
                      </button>
                      <button
                        type="button"
                        onClick={() => void respondToRoomInvitation(inv.id, 'declined')}
                        className="px-2.5 py-1.5 rounded-lg border border-emerald-300 text-emerald-900 text-xs font-semibold"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: FIND FRIENDS + BLOCKED USERS */}
      {isFirebaseStudent && activeTab === 'find' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div>
              <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
                <Search className="w-4 h-4 text-[#1E3A8A]" />
                Search by Exact Student ID
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Ask your classmate for their <span className="font-mono">SB-XXXXXX</span> ID. Emails are never searchable.
              </p>
            </div>

            <form onSubmit={(e) => void handleSearch(e)} className="flex gap-2">
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="e.g. SB-7K4M9P"
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono uppercase text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
              />
              <button
                type="submit"
                disabled={searching || !searchInput.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {searching ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                <span>Find</span>
              </button>
            </form>

            {searchError && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {searchError}
              </p>
            )}

            {searchResult && !searchResult.found && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                No student found with that exact Student ID. Double-check the characters and try again.
              </div>
            )}

            {searchResult?.found && searchResult.profile && (
              <div className="p-4 rounded-xl bg-[#F4F8FD] border border-blue-100 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarBadge
                      name={searchResult.profile.displayName}
                      avatarId={searchResult.profile.avatarId}
                      size="md"
                      availability={searchResult.profile.availability}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">
                        {searchResult.profile.displayName}
                      </div>
                      <div className="text-xs font-mono text-[#1E3A8A]">
                        {searchResult.profile.studentId}
                      </div>
                    </div>
                  </div>

                  {searchResult.relation === 'none' && (
                    <button
                      type="button"
                      disabled={actionBusyId === `send_${searchResult.profile.uid}`}
                      onClick={() => void handleSendFriendRequest(searchResult.profile!)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-semibold shrink-0"
                    >
                      {actionBusyId === `send_${searchResult.profile.uid}` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <UserPlus className="w-3.5 h-3.5" />
                      )}
                      <span>Add Friend</span>
                    </button>
                  )}

                  {searchResult.relation === 'friend' && (
                    <span className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-emerald-900 text-xs font-semibold">
                      Already Friends
                    </span>
                  )}

                  {searchResult.relation === 'outgoing_pending' && (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                      Request Sent
                    </span>
                  )}

                  {searchResult.relation === 'incoming_pending' && (
                    <button
                      type="button"
                      disabled={Boolean(actionBusyId)}
                      onClick={() => void handleSendFriendRequest(searchResult.profile!)}
                      className="px-3 py-1.5 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold shrink-0"
                    >
                      Accept Request
                    </button>
                  )}

                  {searchResult.relation === 'blocked_by_me' && (
                    <span className="px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                      Blocked
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-3 h-fit">
            <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
              <ShieldBan className="w-4 h-4 text-slate-500" />
              Blocked Users ({blocks.length})
            </h2>
            {blocks.length === 0 ? (
              <p className="text-xs text-slate-500">
                You have not blocked any students.
              </p>
            ) : (
              <div className="space-y-2">
                {blocks.map((b) => (
                  <div
                    key={b.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {b.blockedName}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {b.blockedStudentId}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(actionBusyId)}
                      onClick={() => void handleUnblockUser(b)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-[#1E3A8A] text-xs font-semibold text-slate-700 shrink-0"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Unblock</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: LEADERBOARD */}
      {activeTab === 'leaderboard' && (
        <LeaderboardPanel
          session={session}
          attempts={attempts}
          leaderboardPeers={leaderboardPeers}
          leaderboardOptIn={leaderboardOptIn}
          onToggleLeaderboardOptIn={onToggleLeaderboardOptIn}
        />
      )}

      {/* VIEW FRIEND PROFILE MODAL */}
      {viewedFriendProfile && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <AvatarBadge
                  name={viewedFriendProfile.displayName}
                  avatarId={viewedFriendProfile.avatarId}
                  size="lg"
                  availability={viewedFriendProfile.availability}
                />
                <div>
                  <h3 className="text-lg font-display font-bold text-slate-900">
                    {viewedFriendProfile.displayName}
                  </h3>
                  <div className="text-xs font-mono text-[#1E3A8A]">
                    {viewedFriendProfile.studentId}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewedFriendProfile(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
                aria-label="Close profile modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingProfile ? (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Refreshing public profile...</span>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-[#F4F8FD] border border-blue-100 text-xs text-slate-700 space-y-1.5">
                <div>
                  <span className="font-semibold">Availability:</span>{' '}
                  <span className="capitalize">{viewedFriendProfile.availability}</span>
                </div>
                {viewedFriendProfile.createdAtISO && (
                  <div>
                    <span className="font-semibold">Joined SpeakBuddy:</span>{' '}
                    {formatShortDate(viewedFriendProfile.createdAtISO)}
                  </div>
                )}
                <div className="text-slate-500 pt-1">
                  Private practice attempts, scores, and email addresses are kept private.
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setViewedFriendProfile(null)}
                className="px-4 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ENCOURAGE / PRACTICE INVITE MODAL */}
      {encourageTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSendEncouragement(e)}
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-display font-bold text-slate-900">
                  Message {encourageTarget.displayName}
                </h3>
                <p className="text-xs font-mono text-slate-500">
                  {encourageTarget.studentId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEncourageTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
                aria-label="Close encouragement modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
              <button
                type="button"
                onClick={() => setEncourageType('encouragement')}
                className={`py-2 rounded-lg text-xs font-semibold ${
                  encourageType === 'encouragement'
                    ? 'bg-white text-[#1E3A8A] shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Encouragement
              </button>
              <button
                type="button"
                onClick={() => setEncourageType('practice_invite')}
                className={`py-2 rounded-lg text-xs font-semibold ${
                  encourageType === 'practice_invite'
                    ? 'bg-white text-[#1E3A8A] shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Practice Invite
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_REACTIONS.map((item) => (
                <button
                  key={item.emoji}
                  type="button"
                  onClick={() => {
                    setEncourageEmoji(item.emoji);
                    setEncourageText(item.label);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
                    encourageEmoji === item.emoji
                      ? 'border-[#1E3A8A] bg-[#F4F8FD] text-[#1E3A8A]'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {item.emoji} {item.label}
                </button>
              ))}
            </div>

            <div>
              <label
                htmlFor="encourage-text"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Note (max 300 characters)
              </label>
              <textarea
                id="encourage-text"
                rows={3}
                maxLength={300}
                value={encourageText}
                onChange={(e) => setEncourageText(e.target.value)}
                placeholder="Write a supportive speaking note..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
              />
            </div>

            {encourageError && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {encourageError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEncourageTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sendingEncourage || !encourageText.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-60 text-white text-xs font-semibold"
              >
                {sendingEncourage && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Send Now</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REPORT USER MODAL */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSubmitReport(e)}
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-display font-bold text-slate-900">
                  Report {reportTarget.displayName}
                </h3>
                <p className="text-xs font-mono text-slate-500">
                  {reportTarget.studentId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
                aria-label="Close report modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label
                htmlFor="report-reason"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Reason
              </label>
              <select
                id="report-reason"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 bg-white focus:outline-none focus:border-[#1E3A8A]"
              >
                {REPORT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="report-details"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Additional details (optional)
              </label>
              <textarea
                id="report-details"
                rows={3}
                maxLength={1000}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Share helpful context for moderators..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            {reportError && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {reportError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingReport}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold"
              >
                {submittingReport && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Submit Report</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
