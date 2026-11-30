import React, { useMemo } from 'react';
import {
  Mic,
  MessageCircle,
  TrendingUp,
  Trophy,
  Flame,
  ArrowRight,
  ChevronRight,
  Award,
} from 'lucide-react';
import {
  AppView,
  LeaderboardEntry,
  PracticeAttempt,
  UserSession,
} from '../types';
import {
  computeStudentStats,
  formatDuration,
  formatShortDate,
} from '../utils/storage';
import { ProgressionLineChart } from '../components/ScoreCharts';

interface StudentDashboardViewProps {
  session: UserSession;
  attempts: PracticeAttempt[];
  leaderboardPeers: LeaderboardEntry[];
  leaderboardOptIn: boolean;
  onNavigate: (view: AppView) => void;
  onSelectAttempt: (attempt: PracticeAttempt) => void;
}

export const StudentDashboardView: React.FC<StudentDashboardViewProps> = ({
  session,
  attempts,
  leaderboardPeers,
  leaderboardOptIn,
  onNavigate,
  onSelectAttempt,
}) => {
  const stats = useMemo(() => computeStudentStats(attempts), [attempts]);
  const recentAttempts = [...attempts].reverse().slice(0, 4);

  const skillRows = [
    { name: 'Fluency', score: stats.skills.fluency, delta: stats.skillDeltas.fluency, barColor: 'bg-[#10B981]' },
    { name: 'Pronunciation', score: stats.skills.pronunciation, delta: stats.skillDeltas.pronunciation, barColor: 'bg-[#0284C7]' },
    { name: 'Grammar', score: stats.skills.grammar, delta: stats.skillDeltas.grammar, barColor: 'bg-[#D97706]' },
    { name: 'Vocabulary', score: stats.skills.vocabulary, delta: stats.skillDeltas.vocabulary, barColor: 'bg-[#1E3A8A]' },
  ];

  // Top 4 anonymous leaderboard preview
  const previewLeaderboard = useMemo(() => {
    const entries = [...leaderboardPeers];
    if (leaderboardOptIn && attempts.length > 0) {
      entries.push({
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
    return entries.sort((a, b) => b.weeklyScore - a.weeklyScore).slice(0, 4);
  }, [leaderboardPeers, leaderboardOptIn, session.id, stats, attempts.length]);

  const latestAttempt = attempts[attempts.length - 1];

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white rounded-2xl border border-slate-200 p-6">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <span>Student Workspace</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{session.id}</span>
          </div>
          <h1 className="text-2xl font-display font-bold text-slate-900">
            Welcome back, {session.name}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Continuous practice builds natural fluency—record a new response whenever you are ready.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('buddy')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 text-[#10B981]" />
            Chat with Buddy
          </button>
          <button
            type="button"
            onClick={() => onNavigate('practice')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Mic className="w-4 h-4 text-[#A7F3D0]" />
            Start Speaking Practice
          </button>
        </div>
      </div>

      {/* 5 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Average Score</span>
            <TrendingUp className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="text-2xl font-display font-bold text-slate-900 tabular-nums">
            {stats.averageScore}
            <span className="text-sm font-normal text-slate-400"> / 100</span>
          </div>
          <div className="text-xs text-emerald-700 mt-1">
            Across {stats.totalAttempts} completed {stats.totalAttempts === 1 ? 'attempt' : 'attempts'}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Proficiency Level</span>
            <Award className="w-4 h-4 text-[#1E3A8A]" />
          </div>
          <div className="text-base font-display font-bold text-[#1E3A8A] leading-snug">
            {stats.currentLevel}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {attempts.length === 0
              ? 'Complete an attempt to get assessed'
              : 'Based on latest AI evaluation'}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Completed Attempts</span>
            <Mic className="w-4 h-4 text-[#1E3A8A]" />
          </div>
          <div className="text-2xl font-display font-bold text-slate-900 tabular-nums">
            {stats.totalAttempts}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Unlimited continuous practice
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Personal Best</span>
            <Trophy className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-display font-bold text-slate-900 tabular-nums">
            {stats.personalBest}
            <span className="text-sm font-normal text-slate-400"> / 100</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Highest single-attempt score
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Practice Streak</span>
            <Flame className="w-4 h-4 text-orange-500" />
          </div>
          <div className="text-2xl font-display font-bold text-slate-900 tabular-nums">
            {stats.streakDays} <span className="text-sm font-normal text-slate-500">days</span>
          </div>
          <div className="text-xs text-emerald-700 mt-1">
            {stats.streakDays === 0
              ? 'Start practicing to build a streak'
              : 'Consistent daily momentum'}
          </div>
        </div>
      </div>

      {/* Main Analytics Split: Progression Chart + Skill Bars */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-lg font-display font-bold text-slate-900">
                Score Progression
              </h2>
              <p className="text-xs text-slate-500">
                Every completed attempt plotted dynamically · Click any point to inspect AI feedback
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('performance')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline whitespace-nowrap"
            >
              <span>Full Analytics</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <ProgressionLineChart
            attempts={attempts}
            activeSeries={['overall']}
            onSelectAttempt={onSelectAttempt}
          />
        </div>

        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900">
              Skill Breakdown
            </h2>
            <p className="text-xs text-slate-500 mb-5">
              Average scores across all attempts vs. your first attempt
            </p>

            <div className="space-y-4">
              {skillRows.map((skill) => (
                <div key={skill.name}>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <span className="font-medium text-slate-800">{skill.name}</span>
                    <div className="flex items-center gap-2 font-mono tabular-nums text-xs">
                      <span className="font-semibold text-slate-900">{skill.score}%</span>
                      <span
                        className={
                          attempts.length === 0
                            ? 'text-slate-400'
                            : skill.delta >= 0
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                        }
                      >
                        {attempts.length === 0
                          ? '—'
                          : skill.delta >= 0
                            ? `+${skill.delta}`
                            : skill.delta}
                      </span>
                    </div>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${skill.barColor} transition-all duration-300`}
                      style={{ width: `${skill.score}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Overall improvement since #1</span>
            <span className="font-mono tabular-nums font-semibold text-emerald-700">
              {attempts.length > 1
                ? `${attempts[attempts.length - 1].overallScore - attempts[0].overallScore >= 0 ? '+' : ''}${attempts[attempts.length - 1].overallScore - attempts[0].overallScore} pts`
                : attempts.length === 1
                  ? 'Baseline set'
                  : 'No attempts yet'}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom 3-Column Section: Recent Practice + AI Feedback Summary + Anonymous Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Practice */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-display font-bold text-slate-900">
              Recent Practice
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('performance')}
              className="text-xs font-semibold text-[#1E3A8A] hover:underline whitespace-nowrap"
            >
              View All
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {recentAttempts.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No completed attempts yet. Start your first speaking session above.
              </div>
            ) : (
              recentAttempts.map((attempt) => (
                <button
                  key={attempt.id}
                  type="button"
                  onClick={() => onSelectAttempt(attempt)}
                  className="w-full py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 -mx-2 px-2 rounded-xl transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {attempt.topic}
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                      <span className="font-mono tabular-nums">#{attempt.attemptNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span>{attempt.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDuration(attempt.durationSeconds)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatShortDate(attempt.dateISO)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono tabular-nums text-sm font-bold text-[#1E3A8A]">
                      {attempt.overallScore}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* AI Feedback Summary */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900 mb-1">
              AI Feedback Summary
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              {latestAttempt
                ? `Synthesized from Attempt #${latestAttempt.attemptNumber} (${latestAttempt.topic})`
                : 'Complete a speaking session to receive personalized coaching.'}
            </p>

            {latestAttempt && (
              <div className="space-y-4">
                <p className="text-sm text-slate-700 leading-relaxed">
                  {latestAttempt.summary}
                </p>
                <div className="pt-3 border-t border-slate-100">
                  <div className="text-xs font-semibold text-emerald-800 mb-1">
                    Top Strength
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {latestAttempt.strengths?.[0] || 'Steady communication clarity.'}
                  </p>
                </div>
                <div className="pt-3 border-t border-slate-100">
                  <div className="text-xs font-semibold text-[#1E3A8A] mb-1">
                    Next Focus
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {latestAttempt.actionableTips?.[0] ||
                      'Continue practicing with varied linking phrases.'}
                  </p>
                </div>
              </div>
            )}
          </div>

          {latestAttempt && (
            <button
              type="button"
              onClick={() => onSelectAttempt(latestAttempt)}
              className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline"
            >
              <span>Read full evaluation</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Anonymous Leaderboard Preview */}
        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-base font-display font-bold text-slate-900">
                Weekly Peers
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('performance')}
                className="text-xs font-semibold text-[#1E3A8A] hover:underline whitespace-nowrap"
              >
                Leaderboard
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Anonymous IDs only
            </p>

            <div className="space-y-2.5">
              {previewLeaderboard.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  No peer rankings yet. Complete a speaking attempt to join the leaderboard.
                </div>
              ) : (
                previewLeaderboard.map((peer, idx) => (
                  <div
                    key={peer.anonymousId}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-sm ${
                      peer.isCurrentUser
                        ? 'bg-[#ECFDF5] border border-[#A7F3D0] text-emerald-950 font-semibold'
                        : 'bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono tabular-nums text-xs text-slate-400 w-4">
                        {idx + 1}.
                      </span>
                      <span className="truncate font-mono text-xs">{peer.anonymousId}</span>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-bold text-[#1E3A8A]">
                      {peer.weeklyScore}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
            {leaderboardOptIn
              ? 'Your anonymous ID is visible to peers.'
              : 'You are currently opted out of ranking.'}
          </div>
        </div>
      </div>
    </div>
  );
};
