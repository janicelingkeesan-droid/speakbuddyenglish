import React, { useState } from 'react';
import {
  Mic,
  UsersRound,
  Flame,
  Copy,
  Check,
  ArrowRight,
  UserPlus,
  Mail,
  Sparkles,
  Award,
  ChevronRight,
  Clock,
} from 'lucide-react';
import {
  AppView,
  EncouragementMessageRecord,
  FirestoreGroupSessionRecord,
  FriendRequestRecord,
  GroupAttemptRecord,
  GroupSessionRecord,
  PracticeAttempt,
  RoomInvitationRecord,
  StudentPrivateStats,
  UserSession,
} from '../types';
import { AvatarBadge } from '../components/AvatarBadge';
import { formatDuration, formatShortDate } from '../utils/storage';

interface HomeViewProps {
  session: UserSession;
  stats: StudentPrivateStats;
  attempts: PracticeAttempt[];
  groupSessions: GroupSessionRecord[];
  firestoreGroupSessions?: FirestoreGroupSessionRecord[];
  groupAttempts?: GroupAttemptRecord[];
  incomingRequests: FriendRequestRecord[];
  roomInvitations: RoomInvitationRecord[];
  encouragements: EncouragementMessageRecord[];
  syncLoading?: boolean;
  syncError?: string | null;
  onRetrySync?: () => void;
  onAcceptRoomInvite?: (inv: RoomInvitationRecord) => Promise<void>;
  onNavigate: (view: AppView) => void;
  onSelectAttempt: (attempt: PracticeAttempt) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  session,
  stats,
  attempts,
  groupSessions,
  firestoreGroupSessions = [],
  groupAttempts = [],
  incomingRequests,
  roomInvitations,
  encouragements,
  syncLoading = false,
  syncError = null,
  onRetrySync,
  onAcceptRoomInvite,
  onNavigate,
  onSelectAttempt,
}) => {
  const [copiedId, setCopiedId] = useState(false);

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

  const recentIndividual = [...attempts].reverse().slice(0, 3);
  const recentGroupDemo = [...groupSessions].slice(0, 3);
  const recentGroupLive = [...firestoreGroupSessions].slice(0, 3);
  const totalGroupCount = session.isDemo
    ? groupSessions.length
    : groupAttempts.length;
  const totalPractices = stats.totalIndividualAttempts + totalGroupCount;
  const pendingInvites = roomInvitations.filter((inv) => inv.status === 'pending');

  return (
    <div className="space-y-6">
      {syncError && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-center justify-between gap-3">
          <span>{syncError}</span>
          {onRetrySync && (
            <button
              type="button"
              onClick={onRetrySync}
              className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-amber-900 shrink-0"
            >
              Retry
            </button>
          )}
        </div>
      )}
      {/* Personalized Welcome Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start sm:items-center gap-4">
          <AvatarBadge
            name={session.name}
            avatarId={session.avatarId}
            size="lg"
            availability={session.availability ?? 'online'}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
              <span>{session.isDemo ? 'Demo Student Preview' : 'SpeakBuddy Student'}</span>
              <span aria-hidden="true">·</span>
              <span>Never speak alone.</span>
            </div>
            <h1 className="text-2xl font-display font-bold text-slate-900 truncate">
              Welcome back, {session.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F4F8FD] border border-blue-100 text-xs font-mono font-semibold text-[#1E3A8A]">
                ID: {session.id}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyId()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:border-[#1E3A8A] bg-white text-xs font-semibold text-slate-700 transition-colors"
              >
                {copiedId ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#10B981]" />
                    <span className="text-[#10B981]">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#1E3A8A]" />
                    <span>Copy ID</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Quick Speaking Actions */}
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('practice')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Mic className="w-4 h-4 text-[#A7F3D0]" />
            <span>Individual Speaking</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('group')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-emerald-950 text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <UsersRound className="w-4 h-4 text-[#10B981]" />
            <span>Group Speaking</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Daily Streak</span>
            <Flame className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-3xl font-display font-bold text-slate-900 tabular-nums">
            {stats.currentStreak}{' '}
            <span className="text-sm font-normal text-slate-500">
              {stats.currentStreak === 1 ? 'day' : 'days'}
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Longest streak: {stats.longestStreak} {stats.longestStreak === 1 ? 'day' : 'days'}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Total Speaking Practices</span>
            <Mic className="w-4 h-4 text-[#1E3A8A]" />
          </div>
          <div className="text-3xl font-display font-bold text-slate-900 tabular-nums">
            {totalPractices}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {stats.totalIndividualAttempts} individual · {totalGroupCount} group
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Average Speaking Score</span>
            <Award className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="text-3xl font-display font-bold text-slate-900 tabular-nums">
            {totalPractices > 0 && stats.averageScore > 0 ? stats.averageScore : '—'}
            {totalPractices > 0 && stats.averageScore > 0 && (
              <span className="text-sm font-normal text-slate-400"> / 100</span>
            )}
          </div>
          <div className="text-xs text-[#1E3A8A] font-medium mt-1 truncate">
            {stats.proficiencyLevel}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Social Inbox</span>
            <UserPlus className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="text-3xl font-display font-bold text-slate-900 tabular-nums">
            {incomingRequests.length + pendingInvites.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {incomingRequests.length} friend req · {pendingInvites.length} room invites
          </div>
        </div>
      </div>

      {/* Main Content Grid: Activity + Social */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 cols: Recent Speaking Activity */}
        <div className="lg:col-span-7 space-y-6">
          {/* Recent Individual Attempts */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-display font-bold text-slate-900">
                  Recent Individual Speaking Attempts
                </h2>
                <p className="text-xs text-slate-500">
                  Your latest recorded MUET & CEFR solo evaluations
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('practice')}
                className="text-xs font-semibold text-[#1E3A8A] hover:underline inline-flex items-center gap-1"
              >
                Practice <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {syncLoading ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-12 rounded-xl bg-slate-100" />
                <div className="h-12 rounded-xl bg-slate-100" />
              </div>
            ) : recentIndividual.length === 0 ? (
              <div className="p-6 rounded-xl bg-[#F4F8FD] border border-dashed border-blue-200 text-center space-y-2">
                <Mic className="w-6 h-6 text-[#1E3A8A] mx-auto" />
                <div className="text-sm font-semibold text-slate-800">
                  No speaking attempts yet
                </div>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Record your first MUET topic response in Individual Speaking to earn your first daily streak and AI score breakdown.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('practice')}
                  className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#172554]"
                >
                  Start First Practice
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentIndividual.map((att) => (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => onSelectAttempt(att)}
                    className="w-full py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-left hover:bg-[#F4F8FD] px-2 rounded-xl transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono text-[#1E3A8A] font-semibold">
                          #{att.attemptNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{att.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDuration(att.durationSeconds)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatShortDate(att.dateISO)}</span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                        {att.topic}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono tabular-nums text-sm font-bold text-[#1E3A8A]">
                        {att.overallScore}/100
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Recent Group Speaking Sessions */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-display font-bold text-slate-900">
                  Recent Group Speaking Sessions
                </h2>
                <p className="text-xs text-slate-500">
                  Collaborative MUET group discussions you have completed
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('group')}
                className="text-xs font-semibold text-[#10B981] hover:underline inline-flex items-center gap-1"
              >
                Group Room <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {session.isDemo ? (
              recentGroupDemo.length === 0 ? (
                <div className="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                  No completed group speaking sessions yet. Visit Speaking → Group Speaking to practice with peers.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {recentGroupDemo.map((sess) => (
                    <div
                      key={sess.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-slate-500">
                          {sess.category} · {formatShortDate(sess.completedAtISO)} ·{' '}
                          {sess.participants.length} participants
                        </div>
                        <div className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                          {sess.topic}
                        </div>
                      </div>
                      <div className="font-mono font-bold text-sm text-[#10B981] shrink-0 tabular-nums">
                        {sess.assessment.overallGroupScore}/100
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : recentGroupLive.length === 0 ? (
              <div className="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                No completed group speaking sessions yet. Visit Speaking → Group Speaking to create or join a live room.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentGroupLive.map((sess) => (
                  <div
                    key={sess.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500">
                        {sess.category} · {formatShortDate(sess.completedAtISO)} ·{' '}
                        {sess.participantResults.length} participants · Code {sess.roomCode}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                        {sess.topic}
                      </div>
                    </div>
                    <div className="font-mono font-bold text-sm text-[#10B981] shrink-0 tabular-nums">
                      {sess.overallGroupScore !== null ? `${sess.overallGroupScore}/100` : 'Unassessed'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right 5 cols: Pending Friend Requests, Invitations & Encouragements */}
        <div className="lg:col-span-5 space-y-6">
          {/* Pending Friend Requests */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-display font-bold text-slate-900">
                Pending Friend Requests
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('friends')}
                className="text-xs font-semibold text-[#1E3A8A] hover:underline"
              >
                Manage
              </button>
            </div>

            {incomingRequests.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No pending incoming requests. Share your Student ID ({session.id}) on the Friends page to connect with classmates.
              </p>
            ) : (
              <div className="space-y-2.5">
                {incomingRequests.slice(0, 3).map((req) => (
                  <div
                    key={req.id}
                    className="p-3 rounded-xl bg-[#F4F8FD] border border-blue-100 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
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
                    <button
                      type="button"
                      onClick={() => onNavigate('friends')}
                      className="px-2.5 py-1.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold shrink-0"
                    >
                      Review
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Upcoming Group Room Invitations */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#10B981]" />
                Group Room Invitations
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('friends')}
                className="text-xs font-semibold text-[#1E3A8A] hover:underline"
              >
                View All
              </button>
            </div>

            {pendingInvites.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No active room invitations right now.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pendingInvites.slice(0, 3).map((inv) => (
                  <div
                    key={inv.id}
                    className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-emerald-950 truncate">
                        {inv.topic}
                      </div>
                      <div className="text-[11px] text-emerald-800 mt-0.5">
                        Invited by {inv.fromName} ({inv.fromStudentId})
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-mono font-semibold text-emerald-900">
                        {inv.roomCode}
                      </span>
                      {onAcceptRoomInvite && (
                        <button
                          type="button"
                          onClick={() => void onAcceptRoomInvite(inv)}
                          className="px-2.5 py-1 rounded-lg bg-[#10B981] hover:bg-emerald-600 text-white text-[11px] font-semibold"
                        >
                          Join
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Friend Encouragement & Practice Notes */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                Recent Encouragement
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('friends')}
                className="text-xs font-semibold text-[#1E3A8A] hover:underline"
              >
                Open Friends
              </button>
            </div>

            {encouragements.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No encouragement messages or practice invitations yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {encouragements.slice(0, 3).map((msg) => (
                  <div
                    key={msg.id}
                    className="p-3 rounded-xl border border-slate-200 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between text-slate-500">
                      <span className="font-semibold text-[#1E3A8A]">
                        {msg.emoji} {msg.fromName} ({msg.fromStudentId})
                      </span>
                      <span>{formatShortDate(msg.createdAtISO)}</span>
                    </div>
                    <p className="text-slate-700">{msg.text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
