import React from 'react';
import { X, CheckCircle2, ArrowUpRight, Lightbulb, Sparkles } from 'lucide-react';
import { PracticeAttempt } from '../types';
import { formatDuration, formatShortDate } from '../utils/storage';

interface AttemptDetailModalProps {
  attempt: PracticeAttempt | null;
  onClose: () => void;
  onPracticeAgain?: () => void;
}

export const AttemptDetailModal: React.FC<AttemptDetailModalProps> = ({
  attempt,
  onClose,
  onPracticeAgain,
}) => {
  if (!attempt) return null;

  const subScores = [
    { label: 'Fluency', score: attempt.fluencyScore, color: 'bg-[#10B981]' },
    { label: 'Pronunciation', score: attempt.pronunciationScore, color: 'bg-[#0284C7]' },
    { label: 'Grammar', score: attempt.grammarScore, color: 'bg-[#D97706]' },
    { label: 'Vocabulary', score: attempt.vocabularyScore, color: 'bg-[#1E3A8A]' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="attempt-modal-title"
    >
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 bg-white px-6 py-5 border-b border-slate-100">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
              <span className="font-mono tabular-nums font-medium text-[#1E3A8A]">
                Attempt #{attempt.attemptNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span>{attempt.category}</span>
              <span aria-hidden="true">·</span>
              <span>{attempt.difficulty}</span>
              <span aria-hidden="true">·</span>
              <span>{formatShortDate(attempt.dateISO)}</span>
              {attempt.source === 'gemini' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-700 font-medium">Live Gemini AI</span>
                </>
              )}
              {attempt.source === 'fallback' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 font-medium">Simulated Offline Fallback</span>
                </>
              )}
            </div>
            <h2
              id="attempt-modal-title"
              className="text-xl font-display font-bold text-slate-900"
            >
              {attempt.topic}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
            aria-label="Close assessment report"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          {/* Overall Score & Level Summary */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-xl bg-[#F4F8FD] border border-blue-100">
            <div>
              <div className="text-xs font-medium text-slate-500 mb-1">
                Estimated Proficiency Level
              </div>
              <div className="text-lg font-display font-bold text-[#1E3A8A]">
                {attempt.proficiencyLevel}
              </div>
              <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                Duration: {formatDuration(attempt.durationSeconds)}
              </div>
            </div>
            <div className="flex items-baseline gap-1.5 sm:text-right">
              <span className="text-4xl font-display font-extrabold text-[#1E3A8A] tabular-nums">
                {attempt.overallScore}
              </span>
              <span className="text-sm font-medium text-slate-500">/ 100</span>
            </div>
          </div>

          {/* 4 Sub-scores */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {subScores.map((item) => (
              <div
                key={item.label}
                className="p-3.5 rounded-xl border border-slate-200 bg-white"
              >
                <div className="text-xs text-slate-500 mb-1">{item.label}</div>
                <div className="text-xl font-display font-bold text-slate-900 tabular-nums mb-2">
                  {item.score}
                  <span className="text-xs font-normal text-slate-400">/100</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${item.color}`}
                    style={{ width: `${item.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Summary */}
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-1.5 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#10B981]" />
              AI Examiner Summary
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">{attempt.summary}</p>
          </div>

          {/* Strengths & Areas for Improvement */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <h4 className="text-sm font-semibold text-emerald-800 mb-2.5 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                Strengths
              </h4>
              <ul className="space-y-2">
                {attempt.strengths.map((s, idx) => (
                  <li key={idx} className="text-sm text-slate-700 leading-snug flex gap-2">
                    <span className="text-[#10B981] font-bold">·</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-[#1E3A8A] mb-2.5 flex items-center gap-1.5">
                <ArrowUpRight className="w-4 h-4 text-[#1E3A8A]" />
                Areas for Improvement
              </h4>
              <ul className="space-y-2">
                {attempt.areasForImprovement.map((area, idx) => (
                  <li key={idx} className="text-sm text-slate-700 leading-snug flex gap-2">
                    <span className="text-[#1E3A8A] font-bold">·</span>
                    <span>{area}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Actionable Tips */}
          <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-4">
            <h4 className="text-sm font-semibold text-emerald-950 mb-2 flex items-center gap-1.5">
              <Lightbulb className="w-4 h-4 text-[#10B981]" />
              Actionable Tips for Your Next Attempt
            </h4>
            <ul className="space-y-1.5">
              {attempt.actionableTips.map((tip, idx) => (
                <li key={idx} className="text-sm text-emerald-900 leading-snug">
                  {idx + 1}. {tip}
                </li>
              ))}
            </ul>
          </div>

          {/* Captured Transcript */}
          <div className="pt-2 border-t border-slate-100">
            <h4 className="text-xs font-semibold text-slate-500 mb-2">
              Captured Response Transcript
            </h4>
            <p className="text-sm text-slate-600 leading-relaxed bg-slate-50 rounded-xl p-4 border border-slate-100">
              “{attempt.transcript}”
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors whitespace-nowrap"
          >
            Close
          </button>
          {onPracticeAgain && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onPracticeAgain();
              }}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] rounded-lg transition-colors whitespace-nowrap"
            >
              Practice Another Topic
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
