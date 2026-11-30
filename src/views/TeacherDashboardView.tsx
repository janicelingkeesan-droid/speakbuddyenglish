import React, { useMemo, useState } from 'react';
import {
  Download,
  Users,
  TrendingUp,
  Activity,
  UserPlus,
  Sparkles,
  Eye,
  X,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { COHORT_OPTIONS, PRACTICE_TOPICS } from '../data/demoData';
import { PracticeAttempt, StudentRecord } from '../types';
import { computeStudentStats, formatDuration, formatShortDate } from '../utils/storage';
import { SkillComparisonBarChart } from '../components/ScoreCharts';

interface TeacherDashboardViewProps {
  students: StudentRecord[];
  currentStudentAttempts: PracticeAttempt[];
  currentStudentId: string;
  onAddStudent: (student: StudentRecord) => void;
  onToggleStudentStatus: (studentId: string) => void;
}

function mapScoreToLevel(score: number): string {
  if (score <= 0) return 'Not assessed yet';
  if (score < 45) return 'CEFR A2 · MUET Band 2';
  if (score < 58) return 'CEFR B1 · MUET Band 3';
  if (score < 68) return 'CEFR B1+ · MUET Band 3.5';
  if (score < 76) return 'CEFR B2 · MUET Band 4';
  if (score < 85) return 'CEFR B2+ · MUET Band 4.5';
  if (score < 92) return 'CEFR C1 · MUET Band 5';
  return 'CEFR C2 · MUET Band 6';
}

function getNextAnonymousIdentifiers(existing: StudentRecord[]): {
  displayName: string;
  studentId: string;
} {
  const existingIds = new Set(existing.map((s) => s.studentId.toUpperCase()));
  const existingNames = new Set(
    existing.map((s) => (s.displayName || '').toLowerCase().trim())
  );

  let num = existing.length + 1;
  while (true) {
    const padded2 = String(num).padStart(2, '0');
    const padded3 = String(num).padStart(3, '0');
    const candidateName = `Student ${padded2}`;
    const candidateId = `STU-${padded3}`;
    if (
      !existingIds.has(candidateId.toUpperCase()) &&
      !existingNames.has(candidateName.toLowerCase())
    ) {
      return { displayName: candidateName, studentId: candidateId };
    }
    num++;
  }
}

export const TeacherDashboardView: React.FC<TeacherDashboardViewProps> = ({
  students,
  currentStudentAttempts,
  currentStudentId,
  onAddStudent,
  onToggleStudentStatus,
}) => {
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [cohortFilter, setCohortFilter] = useState<string>('All');

  // Add Student modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newStudentId, setNewStudentId] = useState('');
  const [newCohort, setNewCohort] = useState<string>(COHORT_OPTIONS[0]);
  const [newStatus, setNewStatus] = useState<'Active' | 'Inactive'>('Active');
  const [includeSampleAttempts, setIncludeSampleAttempts] = useState(false);
  const [sampleAttemptCount, setSampleAttemptCount] = useState<number>(2);
  const [formError, setFormError] = useState<string | null>(null);

  // Merge live attempts from the active student session into the roster
  const mergedStudents = useMemo(() => {
    const liveStats = computeStudentStats(currentStudentAttempts);
    const latestLive = currentStudentAttempts[currentStudentAttempts.length - 1];
    const hasMatch = students.some(
      (s) => s.studentId.toUpperCase() === currentStudentId.toUpperCase()
    );

    const mapped = students.map((stu) => {
      if (stu.studentId.toUpperCase() !== currentStudentId.toUpperCase()) {
        return stu;
      }
      return {
        ...stu,
        totalAttempts: liveStats.totalAttempts,
        averageScore: liveStats.averageScore,
        fluencyAvg: liveStats.skills.fluency,
        pronunciationAvg: liveStats.skills.pronunciation,
        grammarAvg: liveStats.skills.grammar,
        vocabularyAvg: liveStats.skills.vocabulary,
        proficiencyLevel:
          liveStats.totalAttempts > 0 ? liveStats.currentLevel : 'Not assessed yet',
        streakDays: liveStats.streakDays,
        lastActiveISO: latestLive?.dateISO ?? stu.lastActiveISO,
        recentTopics: [...currentStudentAttempts]
          .reverse()
          .map((a) => ({
            id: a.id,
            dateISO: a.dateISO,
            topic: a.topic,
            category: a.category,
            difficulty: a.difficulty,
            score: a.overallScore,
            fluencyScore: a.fluencyScore,
            pronunciationScore: a.pronunciationScore,
            grammarScore: a.grammarScore,
            vocabularyScore: a.vocabularyScore,
            durationSeconds: a.durationSeconds,
            summary: a.summary,
          })),
      };
    });

    // If a newly registered non-demo student completed attempts in this browser, include them
    if (!hasMatch && currentStudentAttempts.length > 0) {
      const created: StudentRecord = {
        studentId: currentStudentId,
        displayName: `Student ${String(mapped.length + 1).padStart(2, '0')}`,
        cohort: COHORT_OPTIONS[0],
        status: 'Active',
        totalAttempts: liveStats.totalAttempts,
        averageScore: liveStats.averageScore,
        fluencyAvg: liveStats.skills.fluency,
        pronunciationAvg: liveStats.skills.pronunciation,
        grammarAvg: liveStats.skills.grammar,
        vocabularyAvg: liveStats.skills.vocabulary,
        proficiencyLevel: liveStats.currentLevel,
        streakDays: liveStats.streakDays,
        lastActiveISO: latestLive?.dateISO ?? new Date().toISOString(),
        recentTopics: [...currentStudentAttempts]
          .reverse()
          .map((a) => ({
            id: a.id,
            dateISO: a.dateISO,
            topic: a.topic,
            category: a.category,
            difficulty: a.difficulty,
            score: a.overallScore,
            fluencyScore: a.fluencyScore,
            pronunciationScore: a.pronunciationScore,
            grammarScore: a.grammarScore,
            vocabularyScore: a.vocabularyScore,
            durationSeconds: a.durationSeconds,
            summary: a.summary,
          })),
      };
      return [created, ...mapped];
    }

    return mapped;
  }, [students, currentStudentAttempts, currentStudentId]);

  const availableCohorts = useMemo(() => {
    const set = new Set<string>(COHORT_OPTIONS);
    mergedStudents.forEach((s) => {
      if (s.cohort) set.add(s.cohort);
    });
    return Array.from(set);
  }, [mergedStudents]);

  const filteredStudents = useMemo(() => {
    if (cohortFilter === 'All') return mergedStudents;
    return mergedStudents.filter((s) => s.cohort === cohortFilter);
  }, [mergedStudents, cohortFilter]);

  const selectedStudent = useMemo(
    () =>
      selectedStudentId
        ? mergedStudents.find((s) => s.studentId === selectedStudentId) ?? null
        : null,
    [mergedStudents, selectedStudentId]
  );

  const classMetrics = useMemo(() => {
    const activeStudentsCount = filteredStudents.filter(
      (s) => s.status === 'Active'
    ).length;
    const assessedStudents = filteredStudents.filter((s) => s.totalAttempts > 0);
    const assessedCount = assessedStudents.length || 1;
    const totalAttempts = filteredStudents.reduce((s, st) => s + st.totalAttempts, 0);

    const avgScore =
      assessedStudents.length > 0
        ? Math.round(
            assessedStudents.reduce((s, st) => s + st.averageScore, 0) / assessedCount
          )
        : 0;

    const avgSkill = (
      key: 'fluencyAvg' | 'pronunciationAvg' | 'grammarAvg' | 'vocabularyAvg'
    ) =>
      assessedStudents.length > 0
        ? Math.round(
            assessedStudents.reduce((s, st) => s + st[key], 0) / assessedCount
          )
        : 0;

    const skillData = [
      { skill: 'Fluency', classAvg: avgSkill('fluencyAvg'), target: 75 },
      { skill: 'Pronunciation', classAvg: avgSkill('pronunciationAvg'), target: 75 },
      { skill: 'Grammar', classAvg: avgSkill('grammarAvg'), target: 75 },
      { skill: 'Vocabulary', classAvg: avgSkill('vocabularyAvg'), target: 75 },
    ];

    const recentAssessments = filteredStudents
      .flatMap((st) =>
        st.recentTopics.map((rt) => ({
          studentId: st.studentId,
          displayName: st.displayName,
          cohort: st.cohort,
          ...rt,
        }))
      )
      .sort((a, b) => new Date(b.dateISO).getTime() - new Date(a.dateISO).getTime())
      .slice(0, 8);

    const denominator = filteredStudents.length || 1;
    return {
      activeStudents: activeStudentsCount,
      totalRosterCount: filteredStudents.length,
      totalAttempts,
      avgScore,
      weeklyFrequency: (totalAttempts / denominator / 2.2).toFixed(1),
      skillData,
      recentAssessments,
    };
  }, [filteredStudents]);

  const openAddStudentModal = () => {
    const generated = getNextAnonymousIdentifiers(mergedStudents);
    setNewDisplayName(generated.displayName);
    setNewStudentId(generated.studentId);
    setNewCohort(
      cohortFilter !== 'All' ? cohortFilter : COHORT_OPTIONS[0]
    );
    setNewStatus('Active');
    setIncludeSampleAttempts(false);
    setSampleAttemptCount(2);
    setFormError(null);
    setAddModalOpen(true);
  };

  const handleGenerateAnonymousId = () => {
    const generated = getNextAnonymousIdentifiers(mergedStudents);
    setNewDisplayName(generated.displayName);
    setNewStudentId(generated.studentId);
    setFormError(null);
  };

  const handleCreateStudent = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedId = newStudentId.trim().toUpperCase();
    const trimmedName = newDisplayName.trim() || trimmedId;

    if (!trimmedId) {
      setFormError('Please enter a unique Student ID or click “Generate Anonymous ID”.');
      return;
    }

    const duplicate = mergedStudents.some(
      (s) => s.studentId.toUpperCase() === trimmedId
    );
    if (duplicate) {
      setFormError(
        `Student ID "${trimmedId}" already exists in the roster. Please use a unique ID.`
      );
      return;
    }

    const now = Date.now();
    let generatedTopics: StudentRecord['recentTopics'] = [];

    if (includeSampleAttempts) {
      const count = Math.max(1, Math.min(3, sampleAttemptCount));
      generatedTopics = Array.from({ length: count }, (_, idx) => {
        const topicItem =
          PRACTICE_TOPICS[(mergedStudents.length + idx) % PRACTICE_TOPICS.length];
        const base = 70 + ((mergedStudents.length * 3 + idx * 4) % 16);
        const fluencyScore = Math.min(94, base + 1);
        const pronunciationScore = Math.min(94, base - 1);
        const grammarScore = Math.min(94, base - 2);
        const vocabularyScore = Math.min(94, base + 2);
        const score = Math.round(
          (fluencyScore + pronunciationScore + grammarScore + vocabularyScore) / 4
        );
        return {
          id: `sample-${trimmedId}-${idx + 1}`,
          dateISO: new Date(now - idx * 36 * 60 * 60 * 1000).toISOString(),
          topic: topicItem.title,
          category: topicItem.category,
          difficulty: topicItem.difficulty,
          score,
          fluencyScore,
          pronunciationScore,
          grammarScore,
          vocabularyScore,
          durationSeconds: topicItem.recommendedSeconds,
          summary: `Sample speaking evaluation on "${topicItem.title}" with steady structure and relevant examples.`,
        };
      });
    }

    const avgField = (
      fn: (item: StudentRecord['recentTopics'][number]) => number
    ) =>
      generatedTopics.length > 0
        ? Math.round(
            generatedTopics.reduce((acc, item) => acc + fn(item), 0) /
              generatedTopics.length
          )
        : 0;

    const avgScore = avgField((item) => item.score);

    const newRecord: StudentRecord = {
      studentId: trimmedId,
      displayName: trimmedName,
      cohort: newCohort,
      status: newStatus,
      totalAttempts: generatedTopics.length,
      averageScore: avgScore,
      fluencyAvg: avgField((item) => item.fluencyScore ?? item.score),
      pronunciationAvg: avgField((item) => item.pronunciationScore ?? item.score),
      grammarAvg: avgField((item) => item.grammarScore ?? item.score),
      vocabularyAvg: avgField((item) => item.vocabularyScore ?? item.score),
      proficiencyLevel: mapScoreToLevel(avgScore),
      streakDays: generatedTopics.length > 0 ? generatedTopics.length : 0,
      lastActiveISO: new Date(now).toISOString(),
      recentTopics: generatedTopics,
    };

    onAddStudent(newRecord);
    setAddModalOpen(false);
  };

  const handleExportCsv = () => {
    const headers = [
      'Student ID',
      'Display Name',
      'Status',
      'Cohort',
      'Total Attempts',
      'Average Score',
      'Fluency Avg',
      'Pronunciation Avg',
      'Grammar Avg',
      'Vocabulary Avg',
      'Proficiency Level',
      'Latest Attempt Topic',
      'Last Active Date',
    ];

    const rows = filteredStudents.map((s) => {
      const latest = s.recentTopics[0];
      return [
        s.studentId,
        `"${s.displayName || s.studentId}"`,
        s.status,
        `"${s.cohort}"`,
        s.totalAttempts,
        s.totalAttempts > 0 ? s.averageScore : '—',
        s.totalAttempts > 0 ? s.fluencyAvg : '—',
        s.totalAttempts > 0 ? s.pronunciationAvg : '—',
        s.totalAttempts > 0 ? s.grammarAvg : '—',
        s.totalAttempts > 0 ? s.vocabularyAvg : '—',
        `"${s.proficiencyLevel}"`,
        `"${latest ? latest.topic : 'No attempts yet'}"`,
        formatShortDate(s.lastActiveISO),
      ];
    });

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `speakbuddy-class-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500 mb-1">
            Educator Analytics · Anonymized Student Roster · Live Sync
          </div>
          <h1 className="text-2xl font-display font-bold text-slate-900">
            Teacher Dashboard
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Add anonymized learners, track active speaking status, and inspect live completed attempts across cohorts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            value={cohortFilter}
            onChange={(e) => setCohortFilter(e.target.value)}
            aria-label="Filter by cohort"
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:border-[#1E3A8A]"
          >
            <option value="All">All Cohorts</option>
            {availableCohorts.map((cohort) => (
              <option key={cohort} value={cohort}>
                {cohort}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={openAddStudentModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            + Add Student
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#A7F3D0]" />
            Export Class Report (CSV)
          </button>
        </div>
      </div>

      {/* Overview Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Total Participation</span>
            <Users className="w-4 h-4 text-[#1E3A8A]" />
          </div>
          <div className="text-2xl font-display font-bold text-slate-900 tabular-nums">
            {classMetrics.activeStudents}{' '}
            <span className="text-sm font-normal text-slate-500">
              active learners ({classMetrics.totalRosterCount} total)
            </span>
          </div>
          <div className="text-xs text-emerald-700 mt-1 font-mono tabular-nums">
            {classMetrics.totalAttempts} total completed attempts
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Class Average Score</span>
            <TrendingUp className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="text-2xl font-display font-bold text-slate-900 tabular-nums">
            {classMetrics.avgScore > 0 ? classMetrics.avgScore : '—'}
            {classMetrics.avgScore > 0 && (
              <span className="text-sm font-normal text-slate-400"> / 100</span>
            )}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Benchmark target: 75 / 100 (CEFR B2)
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Practice Frequency</span>
            <Activity className="w-4 h-4 text-[#1E3A8A]" />
          </div>
          <div className="text-2xl font-display font-bold text-slate-900 tabular-nums">
            {classMetrics.weeklyFrequency}{' '}
            <span className="text-sm font-normal text-slate-500">attempts / wk</span>
          </div>
          <div className="text-xs text-emerald-700 mt-1">
            Average across enrolled roster
          </div>
        </div>
      </div>

      {/* Skill Comparison Chart + Recent Class Assessments */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="text-lg font-display font-bold text-slate-900">
            Class Skill Comparison
          </h2>
          <p className="text-xs text-slate-500 mb-5">
            Cohort averages across core speaking dimensions vs. 75% benchmark
          </p>
          <SkillComparisonBarChart data={classMetrics.skillData} />
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="text-lg font-display font-bold text-slate-900 mb-1">
            Recent Class Assessment History
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Latest AI-evaluated speaking submissions across students
          </p>

          {classMetrics.recentAssessments.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No completed attempts in this cohort yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {classMetrics.recentAssessments.map((item, idx) => (
                <div
                  key={`${item.studentId}-${idx}`}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-[#1E3A8A]">
                        {item.studentId}
                      </span>
                      {item.displayName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.displayName}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatShortDate(item.dateISO)}</span>
                    </div>
                    <div className="text-sm font-medium text-slate-900 truncate mt-0.5">
                      {item.topic}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-sm font-bold text-[#1E3A8A] shrink-0">
                    {item.score}/100
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Individual Student Progress Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900">
              Individual Student Progress
            </h2>
            <p className="text-xs text-slate-500">
              Toggle Active status inline or click “View Attempts” to inspect each learner’s speaking breakdown
            </p>
          </div>
          <button
            type="button"
            onClick={openAddStudentModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-emerald-950 text-xs font-semibold transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <UserPlus className="w-3.5 h-3.5 text-[#10B981]" />
            + Add Student
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-3 pr-4">Student</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3 pr-4">Cohort</th>
                <th className="py-3 pr-4 text-right">Attempts</th>
                <th className="py-3 pr-4 text-right">Avg Score</th>
                <th className="py-3 pr-4">Latest Attempt</th>
                <th className="py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                    No students in this roster yet. Click “+ Add Student” above to add a learner.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((stu) => {
                  const latest = stu.recentTopics[0];
                  const isActive = stu.status === 'Active';
                return (
                  <tr
                    key={stu.studentId}
                    className="hover:bg-[#F4F8FD]/70 transition-colors"
                  >
                    <td className="py-3.5 pr-4">
                      <div className="font-mono font-semibold text-[#1E3A8A]">
                        {stu.studentId}
                      </div>
                      <div className="text-xs text-slate-500">
                        {stu.displayName || stu.studentId}
                      </div>
                    </td>
                    <td className="py-3.5 pr-4">
                      <button
                        type="button"
                        onClick={() => onToggleStudentStatus(stu.studentId)}
                        title="Click to toggle Active / Inactive status"
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                          isActive
                            ? 'bg-[#ECFDF5] border-[#A7F3D0] text-emerald-900 hover:bg-[#D1FAE5]'
                            : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isActive ? 'bg-[#10B981]' : 'bg-slate-400'
                          }`}
                        />
                        {stu.status}
                      </button>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {formatShortDate(stu.lastActiveISO)}
                      </div>
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-slate-600">{stu.cohort}</td>
                    <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-800">
                      {stu.totalAttempts}
                    </td>
                    <td className="py-3.5 pr-4 text-right font-mono tabular-nums font-bold text-slate-900">
                      {stu.totalAttempts > 0 ? stu.averageScore : '—'}
                    </td>
                    <td className="py-3.5 pr-4 max-w-[220px]">
                      {latest ? (
                        <div>
                          <div className="text-xs font-medium text-slate-800 truncate">
                            {latest.topic}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {formatShortDate(latest.dateISO)} · {latest.score}/100
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">No attempts yet</span>
                      )}
                    </td>
                    <td className="py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedStudentId(stu.studentId)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#1E3A8A] bg-white text-xs font-semibold text-[#1E3A8A] transition-colors whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View Attempts
                      </button>
                    </td>
                  </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Student Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add anonymized student"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <div className="text-xs text-slate-500">Class Roster Management</div>
                <h3 className="text-lg font-display font-bold text-slate-900">
                  Add Student to Roster
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Close add student modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateStudent} className="p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F4F8FD] border border-blue-100">
                <div className="text-xs text-slate-700">
                  Need a fresh anonymized identity?
                </div>
                <button
                  type="button"
                  onClick={handleGenerateAnonymousId}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1E3A8A] text-xs font-semibold text-[#1E3A8A] whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#10B981]" />
                  Generate Anonymous ID
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="add-stu-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Anonymous Display ID / Name
                  </label>
                  <input
                    id="add-stu-name"
                    type="text"
                    value={newDisplayName}
                    onChange={(e) => setNewDisplayName(e.target.value)}
                    placeholder="e.g. Student 07"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="add-stu-id"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Unique Student ID
                  </label>
                  <input
                    id="add-stu-id"
                    type="text"
                    value={newStudentId}
                    onChange={(e) => setNewStudentId(e.target.value)}
                    placeholder="e.g. STU-007"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-mono text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="add-stu-cohort"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Cohort / Group
                  </label>
                  <select
                    id="add-stu-cohort"
                    value={newCohort}
                    onChange={(e) => setNewCohort(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-800 bg-white focus:outline-none focus:border-[#1E3A8A]"
                  >
                    {availableCohorts.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-1">
                    Active Status
                  </span>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
                    {(['Active', 'Inactive'] as const).map((statusOption) => (
                      <button
                        key={statusOption}
                        type="button"
                        onClick={() => setNewStatus(statusOption)}
                        className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                          newStatus === statusOption
                            ? 'bg-white text-[#1E3A8A] shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {statusOption}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 space-y-3">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-slate-800">
                      Include Sample Practice Attempts
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Leave off to start with 0 attempts, or enable for instant demo metrics.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={includeSampleAttempts}
                    onChange={(e) => setIncludeSampleAttempts(e.target.checked)}
                    className="w-4 h-4 accent-[#1E3A8A] rounded"
                  />
                </label>

                {includeSampleAttempts && (
                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
                    <span className="text-xs text-slate-600">
                      Number of sample attempts
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3].map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setSampleAttemptCount(cnt)}
                          className={`px-3 py-1 rounded-lg text-xs font-mono font-semibold ${
                            sampleAttemptCount === cnt
                              ? 'bg-[#1E3A8A] text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {cnt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {formError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-xs font-semibold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#A7F3D0]" />
                  Add Student
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Attempts Drilldown Modal */}
      {selectedStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <div className="text-xs text-slate-500">
                  {selectedStudent.cohort} · {selectedStudent.status} ·{' '}
                  {selectedStudent.proficiencyLevel}
                </div>
                <h3 className="text-lg font-display font-bold text-slate-900">
                  <span className="font-mono text-[#1E3A8A]">
                    {selectedStudent.studentId}
                  </span>
                  {selectedStudent.displayName &&
                    selectedStudent.displayName !== selectedStudent.studentId && (
                      <span className="text-slate-500 font-normal text-sm ml-2">
                        ({selectedStudent.displayName})
                      </span>
                    )}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudentId(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Close student inspection"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-4 gap-3 text-center">
                {[
                  { label: 'Fluency', val: selectedStudent.fluencyAvg },
                  { label: 'Pronunc.', val: selectedStudent.pronunciationAvg },
                  { label: 'Grammar', val: selectedStudent.grammarAvg },
                  { label: 'Vocab.', val: selectedStudent.vocabularyAvg },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="p-3 rounded-xl bg-[#F4F8FD] border border-blue-100"
                  >
                    <div className="text-xs text-slate-500">{s.label}</div>
                    <div className="text-lg font-display font-bold text-[#1E3A8A] tabular-nums">
                      {selectedStudent.totalAttempts > 0 ? s.val : '—'}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Completed Speaking Attempts ({selectedStudent.totalAttempts})
                  </h4>
                  <span className="text-xs text-slate-500">
                    Average:{' '}
                    <span className="font-mono font-bold text-[#1E3A8A]">
                      {selectedStudent.totalAttempts > 0
                        ? `${selectedStudent.averageScore}/100`
                        : '—'}
                    </span>
                  </span>
                </div>

                {selectedStudent.recentTopics.length === 0 ? (
                  <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                    This student has 0 completed attempts so far. Attempts completed in Speaking Studio will appear here automatically.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {selectedStudent.recentTopics.map((rt, i) => (
                      <div
                        key={rt.id ?? i}
                        className="p-3.5 rounded-xl border border-slate-200 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <span>
                            {rt.category} · {rt.difficulty} ·{' '}
                            {formatShortDate(rt.dateISO)}
                            {rt.durationSeconds
                              ? ` · ${formatDuration(rt.durationSeconds)}`
                              : ''}
                          </span>
                          <span className="font-mono font-bold text-[#1E3A8A]">
                            {rt.score}/100
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900">
                          {rt.topic}
                        </div>
                        <p className="text-xs text-slate-600">{rt.summary}</p>
                        {(rt.fluencyScore !== undefined ||
                          rt.pronunciationScore !== undefined) && (
                          <div className="flex flex-wrap gap-3 pt-1 text-[11px] font-mono text-slate-500">
                            {rt.fluencyScore !== undefined && (
                              <span>Fluency {rt.fluencyScore}</span>
                            )}
                            {rt.pronunciationScore !== undefined && (
                              <span>Pronunc. {rt.pronunciationScore}</span>
                            )}
                            {rt.grammarScore !== undefined && (
                              <span>Grammar {rt.grammarScore}</span>
                            )}
                            {rt.vocabularyScore !== undefined && (
                              <span>Vocab {rt.vocabularyScore}</span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
