import React, { useMemo, useState } from 'react';
import { Award, Eye, EyeOff, Flame, ShieldCheck, Trophy } from 'lucide-react';
import {
  LeaderboardEntry,
  PracticeAttempt,
  UserSession,
} from '../types';
import { computeStudentStats } from '../utils/storage';

interface LeaderboardPanelProps {
  session: UserSession;
  attempts: PracticeAttempt[];
  leaderboardPeers: LeaderboardEntry[];
  leaderboardOptIn: boolean;
  onToggleLeaderboardOptIn: (val: boolean) => void;
}

type LeaderboardPeriod = 'weekly' | 'monthly' | 'allTime';

function getRankVisual(index: number): {
  badgeClass: string;
  label: string;
} {
  if (index === 0) {
    return {
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
      label: '#1',
    };
  }
  if (index === 1) {
    return {
      badgeClass: 'bg-slate-200 text-slate-800 border-slate-300',
      label: '#2',
    };
  }
  if (index === 2) {
    return {
      badgeClass: 'bg-orange-100 text-orange-900 border-orange-300',
      label: '#3',
    };
  }
  return {
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    label: `#${index + 1}`,
  };
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  session,
  attempts,
  leaderboardPeers,
  leaderboardOptIn,
  onToggleLeaderboardOptIn,
}) => {
  const [lbPeriod, setLbPeriod] = useState<LeaderboardPeriod>('weekly');
  const stats = useMemo(() => computeStudentStats(attempts), [attempts]);

  const rankedLeaderboard = useMemo(() => {
    const list: LeaderboardEntry[] = [...leaderboardPeers];
    if (leaderboardOptIn && attempts.length > 0) {
      list.push({
        anonymousId: `You (${session.id})`,
        isCurrentUser: true,
        weeklyScore: stats.averageScore,
        monthlyScore: stats.averageScore,
        allTimeScore: stats.averageScore,
        weeklyAttempts: Math.min(attempts.length, 4),
        monthlyAttempts: attempts.length,
        allTimeAttempts: attempts.length,
        streakDays: stats.streakDays,
        proficiencyLevel: stats.currentLevel,
      });
    }

    const scoreKey =
      lbPeriod === 'weekly'
        ? 'weeklyScore'
        : lbPeriod === 'monthly'
          ? 'monthlyScore'
          : 'allTimeScore';

    return list.sort((a, b) => b[scoreKey] - a[scoreKey]);
  }, [
    leaderboardPeers,
    leaderboardOptIn,
    session.id,
    stats,
    attempts.length,
    lbPeriod,
  ]);

  const getScore = (row: LeaderboardEntry) =>
    lbPeriod === 'weekly'
      ? row.weeklyScore
      : lbPeriod === 'monthly'
        ? row.monthlyScore
        : row.allTimeScore;

  const getCount = (row: LeaderboardEntry) =>
    lbPeriod === 'weekly'
      ? row.weeklyAttempts
      : lbPeriod === 'monthly'
        ? row.monthlyAttempts
        : row.allTimeAttempts;

  const topThree = rankedLeaderboard.slice(0, 3);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
      {/* Header + Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold mb-1">
            <Trophy className="w-4 h-4 text-amber-500" />
            <span className={session.isDemo ? 'text-amber-700' : 'text-[#10B981]'}>
              {session.isDemo
                ? 'Demo Mode Leaderboard · Sample Rankings'
                : 'Privacy-Safe Speaking Standings'}
            </span>
          </div>
          <h2 className="text-lg font-display font-bold text-slate-900">
            Speaking Leaderboard
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {session.isDemo
              ? 'Demo Mode shows isolated sample peers alongside your demo score when opted in.'
              : 'Only anonymous Student IDs are displayed. Real classmates’ private assessment scores are never exposed.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Opt-in Toggle */}
          <button
            type="button"
            onClick={() => onToggleLeaderboardOptIn(!leaderboardOptIn)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              leaderboardOptIn
                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-emerald-950'
                : 'bg-slate-100 border-slate-200 text-slate-700'
            }`}
          >
            {leaderboardOptIn ? (
              <>
                <Eye className="w-4 h-4 text-[#10B981]" />
                <span>Opted In (Visible)</span>
              </>
            ) : (
              <>
                <EyeOff className="w-4 h-4 text-slate-500" />
                <span>Opted Out (Hidden)</span>
              </>
            )}
          </button>

          {/* Timeframe filter */}
          <div
            className="flex items-center gap-1 p-1 rounded-xl bg-slate-100"
            role="tablist"
            aria-label="Leaderboard timeframe"
          >
            {(
              [
                { id: 'weekly', label: 'Weekly' },
                { id: 'monthly', label: 'Monthly' },
                { id: 'allTime', label: 'All-Time' },
              ] as Array<{ id: LeaderboardPeriod; label: string }>
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={lbPeriod === p.id}
                onClick={() => setLbPeriod(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  lbPeriod === p.id
                    ? 'bg-white text-[#1E3A8A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Mode Clarity Banner */}
      {!session.isDemo && (
        <div className="rounded-xl bg-[#F4F8FD] border border-blue-100 px-4 py-3 text-xs text-slate-700 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" />
          <span>
            To protect student privacy, SpeakBuddy does not fabricate peer scores or display other students’ private assessment results. Opt in above after completing an Individual Speaking session to track your own standing here.
          </span>
        </div>
      )}

      {/* Top 3 Highlight Strip (shown when 2+ entries exist) */}
      {topThree.length >= 2 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {topThree.map((entry, idx) => {
            const rankStyle = getRankVisual(idx);
            const score = getScore(entry);
            const count = getCount(entry);
            return (
              <div
                key={`podium-${entry.anonymousId}`}
                className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${
                  entry.isCurrentUser
                    ? 'bg-[#ECFDF5] border-[#A7F3D0]'
                    : idx === 0
                      ? 'bg-[#F4F8FD] border-blue-200'
                      : 'bg-slate-50/70 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl border font-mono font-bold text-xs flex items-center justify-center shrink-0 tabular-nums ${rankStyle.badgeClass}`}
                  >
                    {rankStyle.label}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-display font-bold text-slate-900 truncate">
                      {entry.anonymousId}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {entry.proficiencyLevel} · {count} attempts
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-lg font-mono font-bold text-[#1E3A8A] tabular-nums">
                    {score}
                  </div>
                  <div className="text-[11px] text-slate-500 inline-flex items-center gap-1 tabular-nums">
                    <Flame className="w-3 h-3 text-amber-500" />
                    {entry.streakDays}d
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Empty State */}
      {rankedLeaderboard.length === 0 ? (
        <div className="rounded-xl bg-[#F4F8FD] border border-dashed border-blue-200 p-8 text-center space-y-2">
          <Award className="w-7 h-7 text-[#1E3A8A] mx-auto" />
          <div className="text-sm font-semibold text-slate-800">
            {leaderboardOptIn
              ? 'No leaderboard entries yet'
              : 'You are currently opted out of leaderboard rankings'}
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {leaderboardOptIn
              ? 'Complete an Individual Speaking assessment to display your score on the leaderboard.'
              : 'Turn on Opted In (Visible) above to show your own score and proficiency standing.'}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Cards Layout */}
          <div className="space-y-2.5 sm:hidden">
            {rankedLeaderboard.map((row, idx) => {
              const rankStyle = getRankVisual(idx);
              const score = getScore(row);
              const count = getCount(row);
              return (
                <div
                  key={`mobile-${row.anonymousId}`}
                  className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                    row.isCurrentUser
                      ? 'bg-[#ECFDF5]/80 border-[#A7F3D0]'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg border font-mono font-bold text-xs flex items-center justify-center shrink-0 tabular-nums ${rankStyle.badgeClass}`}
                    >
                      {rankStyle.label}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate font-mono">
                        {row.anonymousId}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {row.proficiencyLevel}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        {count} attempts · {row.streakDays}d streak
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-base font-mono font-bold text-[#1E3A8A] tabular-nums">
                      {score}
                    </div>
                    <div className="text-[10px] text-slate-400">avg</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop / Tablet Table Layout */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 pr-4">Rank</th>
                  <th className="py-3 pr-4">Student ID</th>
                  <th className="py-3 pr-4">Proficiency Level</th>
                  <th className="py-3 pr-4 text-right">Attempts</th>
                  <th className="py-3 pr-4 text-right">Streak</th>
                  <th className="py-3 text-right">Avg Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {rankedLeaderboard.map((row, idx) => {
                  const rankStyle = getRankVisual(idx);
                  const score = getScore(row);
                  const count = getCount(row);
                  return (
                    <tr
                      key={row.anonymousId}
                      className={
                        row.isCurrentUser
                          ? 'bg-[#ECFDF5]/80 font-semibold'
                          : 'hover:bg-slate-50'
                      }
                    >
                      <td className="py-3.5 pr-4">
                        <span
                          className={`inline-flex items-center justify-center px-2 py-0.5 rounded-lg border font-mono tabular-nums text-xs font-bold ${rankStyle.badgeClass}`}
                        >
                          {rankStyle.label}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 font-mono text-xs text-slate-900">
                        {row.anonymousId}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-slate-600">
                        {row.proficiencyLevel}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-xs text-slate-700">
                        {count}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-xs text-slate-700">
                        {row.streakDays}d
                      </td>
                      <td className="py-3.5 text-right font-mono tabular-nums font-bold text-[#1E3A8A]">
                        {score}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
