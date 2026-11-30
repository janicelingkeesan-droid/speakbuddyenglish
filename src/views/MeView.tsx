import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  Copy,
  Edit3,
  Flame,
  GraduationCap,
  Loader2,
  Mic,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  AchievementSummary,
  AppView,
  AvailabilityStatus,
  AvatarId,
  GroupAttemptRecord,
  GroupSessionRecord,
  PracticeAttempt,
  StudentPrivateProfile,
  StudentPrivateStats,
  StudentPublicProfile,
  UserSession,
  VocabularyWord,
} from '../types';
import { AVATAR_PRESETS, AvatarBadge } from '../components/AvatarBadge';
import { AchievementsSection } from '../components/AchievementsSection';
import { formatShortDate } from '../utils/storage';
import {
  inspectLegacyLocalData,
  migrateNonDemoLocalDataToFirebase,
} from '../utils/migration';

interface MeViewProps {
  session: UserSession;
  publicProfile: StudentPublicProfile | null;
  privateProfile: StudentPrivateProfile | null;
  profileSyncWarning: string | null;
  stats: StudentPrivateStats;
  attempts: PracticeAttempt[];
  groupSessions: GroupSessionRecord[];
  groupAttempts: GroupAttemptRecord[];
  vocabulary: VocabularyWord[];
  latestScore: number | null;
  achievementSummary: AchievementSummary;
  onUpdateProfile: (updates: {
    displayName: string;
    avatarId: AvatarId;
    availability: AvailabilityStatus;
  }) => Promise<void>;
  onNavigate: (view: AppView) => void;
  onDataMigrated?: () => Promise<void>;
}

const AVAILABILITY_OPTIONS: Array<{
  id: AvailabilityStatus;
  label: string;
  dotClass: string;
  hint: string;
}> = [
  {
    id: 'online',
    label: 'Online',
    dotClass: 'bg-[#10B981]',
    hint: 'Ready for study invites',
  },
  {
    id: 'practicing',
    label: 'Practicing',
    dotClass: 'bg-amber-400',
    hint: 'In a speaking session',
  },
  {
    id: 'away',
    label: 'Away',
    dotClass: 'bg-slate-400',
    hint: 'Taking a break',
  },
];

export const MeView: React.FC<MeViewProps> = ({
  session,
  publicProfile,
  privateProfile,
  profileSyncWarning,
  stats,
  attempts,
  groupSessions,
  groupAttempts,
  vocabulary,
  latestScore,
  achievementSummary,
  onUpdateProfile,
  onNavigate,
  onDataMigrated,
}) => {
  const [copiedId, setCopiedId] = useState(false);
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(session.name);
  const [avatarId, setAvatarId] = useState<AvatarId>(
    publicProfile?.avatarId ?? session.avatarId ?? 'navy-owl'
  );
  const [availability, setAvailability] = useState<AvailabilityStatus>(
    publicProfile?.availability ?? session.availability ?? 'online'
  );
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [migrating, setMigrating] = useState(false);
  const [migrationStatus, setMigrationStatus] = useState<string | null>(null);

  const legacyInspection = React.useMemo(
    () => (session.isDemo ? null : inspectLegacyLocalData()),
    [session.isDemo]
  );

  useEffect(() => {
    setDisplayName(session.name);
    setAvatarId(publicProfile?.avatarId ?? session.avatarId ?? 'navy-owl');
    setAvailability(publicProfile?.availability ?? session.availability ?? 'online');
  }, [session.name, session.avatarId, session.availability, publicProfile]);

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

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || session.isDemo) return;
    const clean = displayName.trim();
    if (!clean) {
      setSaveError('Display name cannot be empty.');
      return;
    }

    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      await onUpdateProfile({
        displayName: clean,
        avatarId,
        availability,
      });
      setEditing(false);
      setSaveMessage('Profile updated.');
      window.setTimeout(() => setSaveMessage(null), 3000);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Could not save profile changes. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const groupCount = session.isDemo ? groupSessions.length : groupAttempts.length;
  const totalPractices = attempts.length + groupCount;
  const hasScoredData = totalPractices > 0 && latestScore !== null;
  const createdDisplay = publicProfile?.createdAtISO
    ? formatShortDate(publicProfile.createdAtISO)
    : privateProfile?.createdAtISO
      ? formatShortDate(privateProfile.createdAtISO)
      : 'Today';
  const updatedDisplay = publicProfile?.updatedAtISO
    ? formatShortDate(publicProfile.updatedAtISO)
    : 'Just now';

  const handleMigrateLegacy = async () => {
    if (migrating || session.isDemo || !session.uid) return;
    setMigrating(true);
    setMigrationStatus(null);
    try {
      const res = await migrateNonDemoLocalDataToFirebase({
        uid: session.uid,
        studentId: session.id,
        existingAttempts: attempts,
        existingVocabulary: vocabulary,
        totalGroupSessions: groupCount,
      });
      await onDataMigrated?.();
      setMigrationStatus(
        `Imported ${res.migratedAttempts} non-demo attempt(s) and ${res.migratedWords} vocabulary word(s).`
      );
    } catch {
      setMigrationStatus('Could not migrate legacy local entries right now.');
    } finally {
      setMigrating(false);
    }
  };

  return (
    <div className="space-y-6">
      {profileSyncWarning && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {profileSyncWarning}
        </div>
      )}

      {/* 1. Student Profile Card */}
      <section
        aria-label="Student Profile"
        className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <AvatarBadge
              name={editing ? displayName || session.name : session.name}
              avatarId={editing ? avatarId : publicProfile?.avatarId ?? session.avatarId}
              size="xl"
              availability={
                editing
                  ? availability
                  : publicProfile?.availability ?? session.availability ?? 'online'
              }
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-[#F4F8FD] border border-blue-100 text-xs font-mono font-semibold text-[#1E3A8A]">
                  {session.id}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyId()}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border border-slate-200 hover:border-[#1E3A8A] text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap"
                >
                  {copiedId ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#10B981]" />
                      <span className="text-[#10B981]">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#1E3A8A]" />
                      <span>Copy Student ID</span>
                    </>
                  )}
                </button>
              </div>
              <h1 className="text-2xl font-display font-bold text-slate-900 mt-1.5 truncate">
                {session.name}
              </h1>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
                <span>
                  {session.isDemo
                    ? 'Demo Mode Profile'
                    : session.authProvider === 'guest'
                      ? 'Guest Session'
                      : 'Verified Firebase Student'}
                </span>
                {session.email && !session.isDemo && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                      Private email: {session.email}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {!session.isDemo && session.authProvider === 'firebase' && (
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditing((prev) => !prev);
                  setSaveError(null);
                  setSaveMessage(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:border-[#1E3A8A] bg-white text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {editing ? (
                  <>
                    <X className="w-4 h-4" />
                    <span>Cancel Edit</span>
                  </>
                ) : (
                  <>
                    <Edit3 className="w-4 h-4 text-[#1E3A8A]" />
                    <span>Edit Profile</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Account Metadata Strip */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              Joined: {createdDisplay}
            </span>
            <span>Last updated: {updatedDisplay}</span>
          </div>
          {!session.isDemo && (
            <span className="text-slate-500">
              Share your Student ID (<span className="font-mono text-[#1E3A8A]">{session.id}</span>) so classmates can add you without seeing your email.
            </span>
          )}
        </div>

        {saveMessage && (
          <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-2.5 text-xs font-semibold text-emerald-900">
            {saveMessage}
          </div>
        )}

        {/* Inline Edit Profile Form */}
        {editing && !session.isDemo && (
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="pt-4 border-t border-slate-100 space-y-5"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label
                  htmlFor="me-display-name"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Display Name
                </label>
                <input
                  id="me-display-name"
                  type="text"
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Enter display name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <div className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Availability Status
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {AVAILABILITY_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAvailability(opt.id)}
                      className={`px-3 py-2 rounded-xl border text-left transition-colors ${
                        availability === opt.id
                          ? 'border-[#1E3A8A] bg-[#F4F8FD] text-[#1E3A8A]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <span className={`w-2 h-2 rounded-full ${opt.dotClass}`} />
                        <span>{opt.label}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                        {opt.hint}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <div className="block text-xs font-semibold text-slate-700 mb-2">
                Avatar Style
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {AVATAR_PRESETS.map((preset) => {
                  const selected = avatarId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setAvatarId(preset.id)}
                      className={`p-3 rounded-xl border flex flex-col items-center gap-2 transition-colors ${
                        selected
                          ? 'border-[#1E3A8A] bg-[#F4F8FD]'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <AvatarBadge
                        name={displayName || session.name}
                        avatarId={preset.id}
                        size="md"
                      />
                      <span className="text-xs font-medium text-slate-700">
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {saveError && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {saveError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-60 text-white text-xs font-semibold transition-colors"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4 text-[#A7F3D0]" />
                    <span>Save Changes</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 2. Key Speaking Statistics */}
      <section aria-label="Key Speaking Statistics">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
              <span>Total Speaking Practices</span>
              <Mic className="w-4 h-4 text-[#1E3A8A]" />
            </div>
            <div className="text-2xl font-display font-bold text-slate-900 tabular-nums">
              {totalPractices}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {attempts.length} individual · {groupCount} group
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
              <span>Current Daily Streak</span>
              <Flame className="w-4 h-4 text-amber-500" />
            </div>
            <div className="text-2xl font-display font-bold text-slate-900 tabular-nums">
              {stats.currentStreak}d
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Longest streak: {stats.longestStreak}d
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
              <span>Average Speaking Score</span>
              <Award className="w-4 h-4 text-[#10B981]" />
            </div>
            <div className="text-2xl font-display font-bold text-[#1E3A8A] tabular-nums">
              {hasScoredData ? `${stats.averageScore}/100` : '—'}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {hasScoredData
                ? 'Across completed evaluations'
                : 'Complete a speaking session'}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
              <span>Current Proficiency Level</span>
              <GraduationCap className="w-4 h-4 text-[#1E3A8A]" />
            </div>
            <div className="text-lg font-display font-bold text-slate-900 truncate mt-0.5">
              {hasScoredData ? stats.proficiencyLevel : 'Not Assessed Yet'}
            </div>
            <div className="text-xs text-slate-500 mt-1 truncate">
              {hasScoredData
                ? 'MUET & CEFR speaking band'
                : 'Needs at least 1 scored practice'}
            </div>
          </div>
        </div>
      </section>

      {/* 3. My Achievements (Featured Badges + Collapsible All Badges) */}
      <AchievementsSection summary={achievementSummary} onNavigate={onNavigate} />

      {/* 4. Detailed Progress / Analytics & Vocabulary Bank Entry Point */}
      <section
        aria-label="Detailed Progress and Analytics"
        className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col md:flex-row md:items-center justify-between gap-5"
      >
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[#10B981] flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4" />
            <span>Analytics, History & Vocabulary Bank</span>
          </div>
          <h2 className="text-lg font-display font-bold text-slate-900">
            Detailed Speaking Progress
          </h2>
          <p className="text-sm text-slate-600 max-w-2xl">
            Explore your skill trend charts, Kuching daily streak calendar, Achievement Journey progression map, Recent Unlocked Badges, full Personal Practice History, and {vocabulary.length} saved Vocabulary Bank word{vocabulary.length === 1 ? '' : 's'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('performance')}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 text-[#A7F3D0]" />
            <span>View Detailed Charts & Vocabulary</span>
            <ArrowRight className="w-4 h-4 text-[#A7F3D0]" />
          </button>
        </div>
      </section>

      {/* Optional Non-Demo Legacy LocalStorage Import */}
      {!session.isDemo &&
        session.uid &&
        legacyInspection &&
        (legacyInspection.hasNonDemoAttempts || legacyInspection.hasNonDemoVocabulary) && (
          <div className="bg-[#F4F8FD] border border-blue-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs text-slate-700 space-y-1">
              <div className="font-bold text-[#1E3A8A]">
                Unmigrated Local Practice Data Detected (Non-Demo)
              </div>
              <p>
                Found {legacyInspection.nonDemoAttempts.length} individual attempt(s) and{' '}
                {legacyInspection.nonDemoVocabulary.length} vocabulary word(s) saved locally in
                this browser (Demo records are excluded automatically).
              </p>
              {migrationStatus && (
                <p className="font-semibold text-emerald-800">{migrationStatus}</p>
              )}
            </div>
            <button
              type="button"
              disabled={migrating}
              onClick={() => void handleMigrateLegacy()}
              className="px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {migrating ? 'Importing...' : 'Import Non-Demo Data to Account'}
            </button>
          </div>
        )}
    </div>
  );
};
