import React, { useMemo, useState } from 'react';
import { Search, Plus, Trash2, Volume2 } from 'lucide-react';
import {
  AchievementSummary,
  AppView,
  DifficultyLevel,
  GroupAttemptRecord,
  PracticeAttempt,
  StudentPrivateStats,
  TopicCategory,
  VocabularyWord,
} from '../types';
import {
  ActivityDaySummary,
  formatDuration,
  formatShortDate,
} from '../utils/storage';
import {
  ProgressionLineChart,
  SkillLineKey,
} from '../components/ScoreCharts';
import { ActivityCalendar } from '../components/ActivityCalendar';
import {
  AchievementJourneySection,
  RecentUnlockedBadgesSection,
} from '../components/AchievementsSection';

interface PerformanceHistoryViewProps {
  attempts: PracticeAttempt[];
  groupAttempts?: GroupAttemptRecord[];
  vocabulary: VocabularyWord[];
  stats: StudentPrivateStats;
  activityDayMap: Record<string, ActivityDaySummary>;
  totalActiveDays: number;
  activityLoading?: boolean;
  achievementSummary: AchievementSummary;
  onNavigate: (view: AppView) => void;
  onSelectAttempt: (attempt: PracticeAttempt) => void;
  onAddVocabularyWord: (word: Omit<VocabularyWord, 'id' | 'addedAtISO'>) => void;
  onDeleteVocabularyWord: (id: string) => void;
}

type RangeFilter = 'last10' | 'last20' | 'all';
type SubTab = 'analytics' | 'history' | 'vocabulary';

const SKILL_OPTIONS: Array<{ key: SkillLineKey; label: string; dotColor: string }> = [
  { key: 'overall', label: 'Overall', dotColor: 'bg-[#1E3A8A]' },
  { key: 'fluency', label: 'Fluency', dotColor: 'bg-[#10B981]' },
  { key: 'pronunciation', label: 'Pronunciation', dotColor: 'bg-[#0284C7]' },
  { key: 'grammar', label: 'Grammar', dotColor: 'bg-[#D97706]' },
  { key: 'vocabulary', label: 'Vocabulary', dotColor: 'bg-[#6366F1]' },
];

export const PerformanceHistoryView: React.FC<PerformanceHistoryViewProps> = ({
  attempts,
  groupAttempts = [],
  vocabulary,
  stats,
  activityDayMap,
  totalActiveDays,
  activityLoading = false,
  achievementSummary,
  onNavigate,
  onSelectAttempt,
  onAddVocabularyWord,
  onDeleteVocabularyWord,
}) => {
  const [activeTab, setActiveTab] = useState<SubTab>('analytics');
  const [historyScope, setHistoryScope] = useState<'all' | 'individual' | 'group'>('all');
  const [inspectedGroupAttempt, setInspectedGroupAttempt] =
    useState<GroupAttemptRecord | null>(null);

  // Analytics filters
  const [rangeFilter, setRangeFilter] = useState<RangeFilter>('all');
  const [activeSeries, setActiveSeries] = useState<SkillLineKey[]>([
    'overall',
    'fluency',
    'grammar',
  ]);
  const [inspectedAttemptId, setInspectedAttemptId] = useState<string | null>(null);

  // History filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | TopicCategory>('All');
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | DifficultyLevel>('All');

  // Add word form
  const [newWord, setNewWord] = useState('');
  const [newPronunciation, setNewPronunciation] = useState('');
  const [newDefinition, setNewDefinition] = useState('');
  const [newExample, setNewExample] = useState('');
  const [newCategory, setNewCategory] = useState('General');
  const [wordError, setWordError] = useState<string | null>(null);

  const rangedAttempts = useMemo(() => {
    if (rangeFilter === 'last10') return attempts.slice(-10);
    if (rangeFilter === 'last20') return attempts.slice(-20);
    return attempts;
  }, [attempts, rangeFilter]);

  const filteredHistory = useMemo(() => {
    const indEntries = attempts.map((a) => ({
      kind: 'individual' as const,
      id: a.id,
      label: `#${a.attemptNumber}`,
      topic: a.topic,
      category: a.category,
      difficulty: a.difficulty as string,
      dateISO: a.dateISO,
      durationSeconds: a.durationSeconds,
      score: a.overallScore,
      transcript: a.transcript,
      rawAttempt: a,
      rawGroup: null as GroupAttemptRecord | null,
    }));

    const grpEntries = groupAttempts.map((g, idx) => ({
      kind: 'group' as const,
      id: g.id,
      label: `Group #${groupAttempts.length - idx}`,
      topic: g.topic,
      category: g.category,
      difficulty: 'Collaborative',
      dateISO: g.dateISO,
      durationSeconds: g.durationSeconds,
      score: g.overallGroupScore,
      transcript: g.transcript,
      rawAttempt: null as PracticeAttempt | null,
      rawGroup: g,
    }));

    return [...indEntries, ...grpEntries]
      .sort((a, b) => Date.parse(b.dateISO) - Date.parse(a.dateISO))
      .filter((entry) => {
        if (historyScope !== 'all' && entry.kind !== historyScope) return false;
        const matchesSearch =
          !searchQuery.trim() ||
          entry.topic.toLowerCase().includes(searchQuery.toLowerCase()) ||
          entry.transcript.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesCat = categoryFilter === 'All' || entry.category === categoryFilter;
        const matchesDiff =
          difficultyFilter === 'All' || entry.difficulty === difficultyFilter;
        return matchesSearch && matchesCat && matchesDiff;
      });
  }, [attempts, groupAttempts, historyScope, searchQuery, categoryFilter, difficultyFilter]);

  const toggleSeries = (key: SkillLineKey) => {
    setActiveSeries((prev) => {
      if (prev.includes(key)) {
        return prev.length === 1 ? prev : prev.filter((k) => k !== key);
      }
      return [...prev, key];
    });
  };

  const firstAttempt = attempts[0];
  const latestAttempt = attempts[attempts.length - 1];

  const handleAddWordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWord.trim() || !newDefinition.trim()) {
      setWordError('Please enter both a word/phrase and its definition.');
      return;
    }
    setWordError(null);
    onAddVocabularyWord({
      word: newWord.trim(),
      pronunciation: newPronunciation.trim() || '/—/',
      definition: newDefinition.trim(),
      example: newExample.trim() || `I practiced using "${newWord.trim()}" in conversation.`,
      category: newCategory.trim() || 'General',
    });
    setNewWord('');
    setNewPronunciation('');
    setNewDefinition('');
    setNewExample('');
  };

  const handlePronounceWord = (word: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(word);
    u.lang = 'en-US';
    window.speechSynthesis.speak(u);
  };

  return (
    <div className="space-y-6">
      {/* Header + Sub-tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500 mb-1">
              Detailed Progress · {attempts.length} Individual · {groupAttempts.length} Group ·{' '}
              {vocabulary.length} Saved Words
            </div>
            <h1 className="text-2xl font-display font-bold text-slate-900">
              Detailed Analytics, History & Vocabulary
            </h1>
          </div>

          <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100">
            {(
              [
                { id: 'analytics', label: 'Analytics & Journey' },
                { id: 'history', label: 'Personal Practice History' },
                { id: 'vocabulary', label: 'Vocabulary Bank' },
              ] as Array<{ id: SubTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white text-[#1E3A8A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* TAB 1: ANALYTICS, CALENDAR, ACHIEVEMENT JOURNEY & RECENT UNLOCKS */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {/* Improvement vs First Attempt Strip */}
          {firstAttempt && latestAttempt && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              {(
                [
                  {
                    label: 'Overall vs. #1',
                    current: latestAttempt.overallScore,
                    delta: latestAttempt.overallScore - firstAttempt.overallScore,
                  },
                  {
                    label: 'Fluency vs. #1',
                    current: latestAttempt.fluencyScore,
                    delta: latestAttempt.fluencyScore - firstAttempt.fluencyScore,
                  },
                  {
                    label: 'Pronunciation vs. #1',
                    current: latestAttempt.pronunciationScore,
                    delta:
                      latestAttempt.pronunciationScore - firstAttempt.pronunciationScore,
                  },
                  {
                    label: 'Grammar vs. #1',
                    current: latestAttempt.grammarScore,
                    delta: latestAttempt.grammarScore - firstAttempt.grammarScore,
                  },
                  {
                    label: 'Vocabulary vs. #1',
                    current: latestAttempt.vocabularyScore,
                    delta: latestAttempt.vocabularyScore - firstAttempt.vocabularyScore,
                  },
                ] as const
              ).map((item) => (
                <div
                  key={item.label}
                  className="bg-white rounded-2xl border border-slate-200 p-4"
                >
                  <div className="text-xs text-slate-500 mb-1">{item.label}</div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-2xl font-display font-bold text-slate-900 tabular-nums">
                      {item.current}
                    </span>
                    <span
                      className={`text-xs font-mono tabular-nums font-semibold ${
                        item.delta >= 0 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {item.delta >= 0 ? `+${item.delta}` : item.delta} pts
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Interactive Multi-Line Chart */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="text-lg font-display font-bold text-slate-900">
                  Skill Trend Comparison
                </h2>
                <p className="text-xs text-slate-500">
                  Toggle individual skills and click any data point to inspect its detailed report
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Range selector */}
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100">
                  {(
                    [
                      { id: 'last10', label: 'Last 10' },
                      { id: 'last20', label: 'Last 20' },
                      { id: 'all', label: 'All Attempts' },
                    ] as Array<{ id: RangeFilter; label: string }>
                  ).map((rf) => (
                    <button
                      key={rf.id}
                      type="button"
                      onClick={() => setRangeFilter(rf.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        rangeFilter === rf.id
                          ? 'bg-white text-[#1E3A8A] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {rf.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Skill toggles */}
            <div className="flex flex-wrap items-center gap-2 mb-5">
              {SKILL_OPTIONS.map((opt) => {
                const active = activeSeries.includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => toggleSeries(opt.key)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#F4F8FD] border-[#1E3A8A] text-[#1E3A8A]'
                        : 'bg-white border-slate-200 text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${opt.dotColor}`} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <ProgressionLineChart
              attempts={rangedAttempts}
              activeSeries={activeSeries}
              height={290}
              selectedAttemptId={inspectedAttemptId}
              onSelectAttempt={(attempt) => {
                setInspectedAttemptId(attempt.id);
                onSelectAttempt(attempt);
              }}
            />
          </div>

          {/* Kuching Daily Activity Calendar */}
          <ActivityCalendar
            activityMap={activityDayMap}
            currentStreak={stats.currentStreak}
            longestStreak={stats.longestStreak}
            totalActiveDays={totalActiveDays}
            loading={activityLoading}
          />

          {/* Achievement Journey & Recent Unlocked Badges */}
          <AchievementJourneySection
            summary={achievementSummary}
            onNavigate={onNavigate}
          />

          <RecentUnlockedBadgesSection
            summary={achievementSummary}
            onNavigate={onNavigate}
          />
        </div>
      )}

      {/* TAB 2: PERSONAL PRACTICE HISTORY */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by topic or transcript keyword..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'individual', label: 'Individual' },
                    { id: 'group', label: 'Group' },
                  ] as const
                ).map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setHistoryScope(sc.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                      historyScope === sc.id
                        ? 'bg-white text-[#1E3A8A] shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>

              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as 'All' | TopicCategory)
                }
                aria-label="Filter by category"
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-white focus:outline-none focus:border-[#1E3A8A]"
              >
                <option value="All">All Categories</option>
                <option value="Education">Education</option>
                <option value="Technology">Technology</option>
                <option value="Environment">Environment</option>
                <option value="Society">Society</option>
                <option value="Daily Life">Daily Life</option>
                <option value="Current Issues">Current Issues</option>
              </select>

              <select
                value={difficultyFilter}
                onChange={(e) =>
                  setDifficultyFilter(e.target.value as 'All' | DifficultyLevel)
                }
                aria-label="Filter by difficulty"
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-white focus:outline-none focus:border-[#1E3A8A]"
              >
                <option value="All">All Levels</option>
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 pr-4">Attempt</th>
                  <th className="py-3 pr-4">Topic</th>
                  <th className="py-3 pr-4">Category / Mode</th>
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 pr-4 text-right">Duration</th>
                  <th className="py-3 pr-4 text-right">Score</th>
                  <th className="py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      {attempts.length + groupAttempts.length === 0
                        ? 'No practice history yet. Complete a session in Individual or Group Speaking to see your attempts here.'
                        : 'No practice attempts match your current filters.'}
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((entry) => (
                    <tr
                      key={`${entry.kind}-${entry.id}`}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-3.5 pr-4 font-mono tabular-nums text-xs text-slate-500">
                        {entry.label}
                      </td>
                      <td className="py-3.5 pr-4 font-medium text-slate-900">
                        <div>{entry.topic}</div>
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-slate-600">
                        {entry.category} · {entry.difficulty}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-slate-500 whitespace-nowrap">
                        {formatShortDate(entry.dateISO)}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-xs text-slate-600">
                        {formatDuration(entry.durationSeconds)}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums font-bold text-[#1E3A8A]">
                        {entry.score}
                      </td>
                      <td className="py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            if (entry.rawAttempt) onSelectAttempt(entry.rawAttempt);
                            else if (entry.rawGroup) setInspectedGroupAttempt(entry.rawGroup);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#F4F8FD] hover:bg-blue-100 text-[#1E3A8A] text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          View Feedback
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: VOCABULARY BANK */}
      {activeTab === 'vocabulary' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddWordSubmit}
            className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
          >
            <h2 className="text-base font-display font-bold text-slate-900">
              Add New Word to Vocabulary Bank
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                placeholder="Word or phrase *"
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#1E3A8A]"
              />
              <input
                type="text"
                value={newPronunciation}
                onChange={(e) => setNewPronunciation(e.target.value)}
                placeholder="Pronunciation e.g. /præɡˈmæt.ɪk/"
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#1E3A8A]"
              />
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Category (e.g. Society)"
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={newDefinition}
                onChange={(e) => setNewDefinition(e.target.value)}
                placeholder="Clear definition *"
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#1E3A8A]"
              />
              <input
                type="text"
                value={newExample}
                onChange={(e) => setNewExample(e.target.value)}
                placeholder="Example sentence"
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
            {wordError && <p className="text-xs text-red-600">{wordError}</p>}
            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Add Word
              </button>
            </div>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-display font-bold text-slate-900">
                Saved Vocabulary ({vocabulary.length})
              </h2>
            </div>

            <div className="divide-y divide-slate-100">
              {vocabulary.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  Your vocabulary bank is empty. Save upgrades from AI Speaking Buddy or add a word above.
                </div>
              ) : (
                vocabulary.map((item) => (
                  <div
                    key={item.id}
                    className="py-4 first:pt-0 last:pb-0 flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-display font-bold text-[#1E3A8A]">
                          {item.word}
                        </span>
                        <span className="text-xs font-mono text-slate-500">
                          {item.pronunciation}
                        </span>
                        <span className="text-xs text-slate-400">
                          · {item.category}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700">{item.definition}</p>
                      <p className="text-xs text-slate-500 italic">“{item.example}”</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handlePronounceWord(item.word)}
                        className="p-2 rounded-lg text-slate-500 hover:text-[#1E3A8A] hover:bg-slate-100 transition-colors"
                        aria-label={`Hear pronunciation of ${item.word}`}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteVocabularyWord(item.id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        aria-label={`Remove ${item.word}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Group Attempt Feedback Modal */}
      {inspectedGroupAttempt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <div className="text-xs text-slate-500">
                  Group Speaking · {inspectedGroupAttempt.category} ·{' '}
                  {formatShortDate(inspectedGroupAttempt.dateISO)}
                </div>
                <h3 className="text-lg font-display font-bold text-slate-900">
                  {inspectedGroupAttempt.topic}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedGroupAttempt(null)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Close
              </button>
            </div>
            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-xl bg-[#F4F8FD]">
                  <div className="text-xs text-slate-500">Overall</div>
                  <div className="text-xl font-mono font-bold text-[#1E3A8A]">
                    {inspectedGroupAttempt.overallGroupScore}/100
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F4F8FD]">
                  <div className="text-xs text-slate-500">Contribution</div>
                  <div className="text-xl font-mono font-bold text-[#1E3A8A]">
                    {inspectedGroupAttempt.contributionScore}/100
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#ECFDF5]">
                  <div className="text-xs text-emerald-800">Collaboration</div>
                  <div className="text-xl font-mono font-bold text-emerald-950">
                    {inspectedGroupAttempt.collaborativeScore}/100
                  </div>
                </div>
              </div>
              <p className="text-sm text-slate-700">{inspectedGroupAttempt.summary}</p>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                <div className="font-semibold text-slate-800 mb-1">Your Submitted Turns</div>
                {inspectedGroupAttempt.transcript}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
