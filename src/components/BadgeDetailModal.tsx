import React from 'react';
import { ArrowRight, Calendar, CheckCircle2, Lock, X } from 'lucide-react';
import { AppView, ComputedAchievement } from '../types';
import { formatShortDate } from '../utils/storage';
import { BadgeArtwork, TIER_VISUAL_THEMES } from './BadgeArtwork';

interface BadgeDetailModalProps {
  badge: ComputedAchievement | null;
  nextRecommendation: ComputedAchievement | null;
  onClose: () => void;
  onSelectBadge: (badge: ComputedAchievement) => void;
  onNavigate: (view: AppView) => void;
}

const CATEGORY_LABELS: Record<ComputedAchievement['category'], string> = {
  practice: 'Speaking Practice Milestone',
  group: 'Group Speaking Achievement',
  streak: 'Daily Streak (Asia/Kuching)',
  performance: 'Gemini AI Performance',
};

export const BadgeDetailModal: React.FC<BadgeDetailModalProps> = ({
  badge,
  nextRecommendation,
  onClose,
  onSelectBadge,
  onNavigate,
}) => {
  if (!badge) return null;

  const theme = TIER_VISUAL_THEMES[badge.tier];
  const recommendedTargetView: AppView =
    badge.category === 'group' ? 'group' : 'practice';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="badge-detail-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        {/* Top Metallic Showcase Header */}
        <div
          className={`relative px-6 pt-6 pb-5 border-b border-slate-100 ${
            badge.unlocked ? theme.cardBg : 'bg-slate-50'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close achievement details"
            className="absolute top-4 right-4 p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-white/80 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-col items-center text-center">
            <BadgeArtwork
              badgeId={badge.id}
              tier={badge.tier}
              unlocked={badge.unlocked}
              size="xl"
            />
            <div className="mt-3 text-xs font-semibold text-slate-500">
              {theme.label} · {theme.levelTitle}
              <span aria-hidden="true"> · </span>
              {CATEGORY_LABELS[badge.category]}
            </div>
            <h3
              id="badge-detail-title"
              className="text-xl font-display font-bold text-slate-900 mt-1"
            >
              {badge.name}
            </h3>
            <p className="text-sm text-slate-600 mt-1.5 max-w-md">
              {badge.description}
            </p>
          </div>
        </div>

        {/* Body Details */}
        <div className="p-6 space-y-4">
          <div className="rounded-xl bg-[#F4F8FD] border border-blue-100 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-slate-700">
                Unlock Requirement
              </span>
              {badge.unlocked ? (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                  Unlocked
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  Locked
                </span>
              )}
            </div>

            <div className="text-sm font-semibold text-slate-900">
              {badge.requirementText}
            </div>

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                <span>
                  Progress: {badge.progress} / {badge.target}{' '}
                  {badge.target === 1 ? badge.unitSingular : badge.unitPlural}
                </span>
                <span className="font-mono font-bold text-[#1E3A8A]">
                  {badge.completionPercent}%
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    badge.unlocked ? theme.barFill : 'bg-[#1E3A8A]'
                  }`}
                  style={{ width: `${badge.completionPercent}%` }}
                />
              </div>
              <div className="text-xs text-slate-600">
                {badge.unlocked && badge.unlockedAt ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-900 font-medium">
                    <Calendar className="w-3.5 h-3.5 text-[#10B981]" />
                    Earned on {formatShortDate(badge.unlockedAt)}
                  </span>
                ) : (
                  <span className="font-medium text-slate-700">
                    {badge.remainingLabel}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Next Achievement Recommendation */}
          {nextRecommendation && nextRecommendation.id !== badge.id && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#10B981]">
                  Next Achievement Recommendation
                </div>
                <div className="text-sm font-bold text-slate-900 truncate">
                  {nextRecommendation.name}
                </div>
                <div className="text-xs text-slate-500 truncate">
                  {nextRecommendation.remainingLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectBadge(nextRecommendation)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 hover:border-[#1E3A8A] text-xs font-semibold text-[#1E3A8A] transition-colors whitespace-nowrap shrink-0"
              >
                <span>View</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Modal Footer Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            {!badge.unlocked && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate(recommendedTargetView);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <span>
                  {badge.category === 'group'
                    ? 'Go to Group Speaking'
                    : 'Practice Now'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
