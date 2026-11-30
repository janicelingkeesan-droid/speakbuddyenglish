import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  ACHIEVEMENT_CATEGORIES,
  TIER_META,
} from '../data/achievementsCatalog';
import {
  AchievementCategory,
  AchievementSummary,
  AppView,
  ComputedAchievement,
} from '../types';
import { formatShortDate } from '../utils/storage';
import {
  BadgeArtwork,
  TIER_VISUAL_THEMES,
  TierEmblem,
} from './BadgeArtwork';
import { BadgeDetailModal } from './BadgeDetailModal';

interface AchievementsSectionProps {
  summary: AchievementSummary;
  onNavigate: (view: AppView) => void;
}

const CATEGORY_ORDER: Array<{ id: AchievementCategory; label: string }> = [
  { id: 'practice', label: 'Speaking Practice' },
  { id: 'group', label: 'Group Speaking' },
  { id: 'streak', label: 'Daily Streaks' },
  { id: 'performance', label: 'Performance' },
];

const BadgeGridCard: React.FC<{
  badge: ComputedAchievement;
  onSelect: (badge: ComputedAchievement) => void;
}> = ({ badge, onSelect }) => {
  const theme = TIER_VISUAL_THEMES[badge.tier];
  return (
    <button
      type="button"
      onClick={() => onSelect(badge)}
      className={`group text-left rounded-2xl border p-3.5 sm:p-4 flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] ${
        badge.unlocked
          ? `${theme.cardBg} ${theme.cardBorder} ${theme.glowShadow}`
          : 'bg-slate-50/90 border-slate-200 hover:border-slate-300'
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
          <span className={badge.unlocked ? theme.textAccent : 'text-slate-500'}>
            {theme.label}
          </span>
          {badge.unlocked ? (
            <span className="inline-flex items-center gap-1 text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
              <span className="hidden sm:inline">Earned</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-slate-400">
              <Lock className="w-3 h-3" />
              <span className="hidden sm:inline">Locked</span>
            </span>
          )}
        </div>

        <div className="my-2.5 flex justify-center">
          <div className="transition-transform duration-200 group-hover:scale-105">
            <BadgeArtwork
              badgeId={badge.id}
              tier={badge.tier}
              unlocked={badge.unlocked}
              size="lg"
            />
          </div>
        </div>

        <h3 className="text-sm font-display font-bold text-slate-900 leading-snug">
          {badge.name}
        </h3>
        <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">
          {badge.description}
        </p>
      </div>

      {/* Progress Bar & Status Footer */}
      <div className="mt-3 pt-2.5 border-t border-slate-200/70 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
          <span>
            {badge.progress}/{badge.target}
          </span>
          <span className="font-mono font-semibold text-slate-800">
            {badge.completionPercent}%
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-200/90 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              badge.unlocked ? theme.barFill : 'bg-slate-400'
            }`}
            style={{ width: `${badge.completionPercent}%` }}
          />
        </div>
        <div className="text-[11px] font-medium truncate text-slate-600">
          {badge.unlocked && badge.unlockedAt
            ? `Earned ${formatShortDate(badge.unlockedAt)}`
            : badge.remainingLabel}
        </div>
      </div>
    </button>
  );
};

export const AchievementsSection: React.FC<AchievementsSectionProps> = ({
  summary,
  onNavigate,
}) => {
  const [expandedAll, setExpandedAll] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<
    'all' | AchievementCategory
  >('all');
  const [inspectedBadge, setInspectedBadge] =
    useState<ComputedAchievement | null>(null);

  const featuredBadges = useMemo(() => {
    const picked: ComputedAchievement[] = [];
    const seen = new Set<string>();

    // Show up to 2 most recent unlocked badges first
    for (const badge of summary.recentUnlockedBadges.slice(0, 2)) {
      if (!seen.has(badge.id)) {
        seen.add(badge.id);
        picked.push(badge);
      }
    }

    // Highlight next badge to unlock
    if (summary.nextBadgeToUnlock && !seen.has(summary.nextBadgeToUnlock.id)) {
      seen.add(summary.nextBadgeToUnlock.id);
      picked.push(summary.nextBadgeToUnlock);
    }

    // Fill up to 3 featured badges using remaining unlocked or closest-to-unlock
    const remainingPool = [
      ...summary.recentUnlockedBadges,
      ...summary.achievements.filter((a) => !a.unlocked),
    ];
    for (const badge of remainingPool) {
      if (picked.length >= 3) break;
      if (!seen.has(badge.id)) {
        seen.add(badge.id);
        picked.push(badge);
      }
    }

    return picked;
  }, [
    summary.achievements,
    summary.nextBadgeToUnlock,
    summary.recentUnlockedBadges,
  ]);

  const filteredBadges = useMemo(() => {
    if (selectedCategory === 'all') return summary.achievements;
    return summary.achievements.filter(
      (item) => item.category === selectedCategory
    );
  }, [selectedCategory, summary.achievements]);

  return (
    <>
      <section
        aria-labelledby="my-achievements-heading"
        className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5"
      >
        {/* Top Heading + Compact Summary */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#10B981] flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" />
              <span>
                {summary.isDemo
                  ? 'Demo Mode Achievements'
                  : 'Collectible MUET Speaking Honors'}
              </span>
            </div>
            <h2
              id="my-achievements-heading"
              className="text-xl font-display font-bold text-slate-900 mt-1"
            >
              My Achievements
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Every practice brings you one step closer to greatness.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-3">
              <TierEmblem
                tier={summary.currentTier}
                active={summary.unlockedCount > 0}
              />
              <div>
                <div className="text-xs text-slate-500">Current Tier</div>
                <div className="text-sm font-display font-bold text-[#1E3A8A]">
                  {summary.currentLevelTitle}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#F4F8FD] border border-blue-100 px-4 py-2.5">
              <div className="text-[11px] text-slate-600">Badges Unlocked</div>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-display font-bold text-[#1E3A8A] tabular-nums">
                  {summary.unlockedCount}
                </span>
                <span className="text-xs font-medium text-slate-500 tabular-nums">
                  / {summary.totalCount} ({summary.completionPercentage}%)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Overall Progress Bar */}
        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#10B981] transition-all duration-300"
            style={{ width: `${summary.completionPercentage}%` }}
          />
        </div>

        {/* Default Featured Badges Selection */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-500">
              Featured & Upcoming Badges
            </h3>
            <span className="text-xs text-slate-500">
              Click any badge to view details
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {featuredBadges.map((badge) => {
              const theme = TIER_VISUAL_THEMES[badge.tier];
              return (
                <button
                  key={`featured-${badge.id}`}
                  type="button"
                  onClick={() => setInspectedBadge(badge)}
                  className={`flex items-center gap-3.5 p-3.5 rounded-2xl border text-left transition-all hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] ${
                    badge.unlocked
                      ? `${theme.cardBg} ${theme.cardBorder} ${theme.glowShadow}`
                      : 'bg-slate-50/90 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <BadgeArtwork
                    badgeId={badge.id}
                    tier={badge.tier}
                    unlocked={badge.unlocked}
                    size="sm"
                    showRibbons={false}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1 text-[11px] font-semibold">
                      <span
                        className={
                          badge.unlocked ? theme.textAccent : 'text-slate-500'
                        }
                      >
                        {badge.unlocked ? 'Earned' : 'Up Next'}
                      </span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {badge.completionPercent}%
                      </span>
                    </div>
                    <div className="text-sm font-display font-bold text-slate-900 truncate mt-0.5">
                      {badge.name}
                    </div>
                    <div className="text-[11px] text-slate-600 truncate">
                      {badge.unlocked && badge.unlockedAt
                        ? `Earned ${formatShortDate(badge.unlockedAt)}`
                        : badge.remainingLabel}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Expand / Collapse All Badges Control */}
        <div className="flex justify-center pt-1">
          <button
            type="button"
            aria-expanded={expandedAll}
            onClick={() => setExpandedAll((prev) => !prev)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#1E3A8A]/25 bg-[#F4F8FD] hover:bg-blue-50 hover:border-[#1E3A8A] text-[#1E3A8A] text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Award className="w-4 h-4 text-[#10B981]" />
            <span>
              {expandedAll
                ? 'Show Less'
                : `View All Badges (${summary.totalCount})`}
            </span>
            {expandedAll ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Collapsible Complete Badge Collection */}
        <AnimatePresence initial={false}>
          {expandedAll && (
            <motion.div
              key="all-badges-collection"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="pt-4 border-t border-slate-100 space-y-5"
            >
              {/* Category Filter Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100"
                  role="tablist"
                  aria-label="Filter badges by category"
                >
                  {ACHIEVEMENT_CATEGORIES.map((cat) => {
                    const active = selectedCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#1E3A8A] text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
                <span className="text-xs text-slate-500 tabular-nums">
                  Showing {filteredBadges.length} badge
                  {filteredBadges.length === 1 ? '' : 's'}
                </span>
              </div>

              {/* Organized by Category when "All Badges" is selected, or flat category grid */}
              {selectedCategory === 'all' ? (
                <div className="space-y-6">
                  {CATEGORY_ORDER.map((cat) => {
                    const items = summary.achievements.filter(
                      (b) => b.category === cat.id
                    );
                    const unlockedInCat = items.filter((b) => b.unlocked).length;
                    return (
                      <div key={cat.id} className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-display font-bold text-slate-900">
                            {cat.label}
                          </h3>
                          <span className="text-xs font-mono text-slate-500 tabular-nums">
                            {unlockedInCat}/{items.length} unlocked
                          </span>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
                          {items.map((badge) => (
                            <BadgeGridCard
                              key={badge.id}
                              badge={badge}
                              onSelect={setInspectedBadge}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
                  {filteredBadges.map((badge) => (
                    <BadgeGridCard
                      key={badge.id}
                      badge={badge}
                      onSelect={setInspectedBadge}
                    />
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <BadgeDetailModal
        badge={inspectedBadge}
        nextRecommendation={summary.nextBadgeToUnlock}
        onClose={() => setInspectedBadge(null)}
        onSelectBadge={(next) => setInspectedBadge(next)}
        onNavigate={onNavigate}
      />
    </>
  );
};

export const AchievementJourneySection: React.FC<AchievementsSectionProps> = ({
  summary,
}) => {
  return (
    <section
      aria-labelledby="achievement-journey-heading"
      className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2
            id="achievement-journey-heading"
            className="text-lg font-display font-bold text-slate-900"
          >
            Achievement Journey
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Progress through five collectible tiers from Bronze Beginner to Diamond Master.
          </p>
        </div>
        <div className="text-xs font-semibold text-[#1E3A8A] tabular-nums">
          {summary.unlockedCount} of {summary.totalCount} total badges unlocked
        </div>
      </div>

      {/* Connected Progression Map */}
      <div className="relative grid grid-cols-1 lg:grid-cols-5 gap-3.5">
        {summary.journeyMilestones.map((node, index) => {
          const theme = TIER_VISUAL_THEMES[node.tier];
          const isCompleted = node.status === 'completed';
          const isCurrent = node.status === 'current';
          const isActiveTier = isCompleted || isCurrent;

          return (
            <div key={node.tier} className="relative flex flex-col">
              {index < summary.journeyMilestones.length - 1 && (
                <div
                  aria-hidden="true"
                  className={`hidden lg:block absolute top-10 -right-3.5 w-3.5 h-1 z-0 rounded-full ${
                    isCompleted ? 'bg-[#10B981]' : 'bg-slate-200'
                  }`}
                />
              )}

              <div
                className={`relative z-10 flex-1 rounded-2xl border p-4 transition-all ${
                  isCurrent
                    ? `${theme.cardBg} border-[#1E3A8A] ring-2 ring-[#1E3A8A]/15`
                    : isCompleted
                      ? `${theme.cardBg} ${theme.cardBorder}`
                      : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-[11px] font-mono font-bold text-slate-500 tabular-nums">
                    0{index + 1}
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      isCompleted
                        ? 'text-emerald-800'
                        : isCurrent
                          ? 'text-[#1E3A8A]'
                          : 'text-slate-500'
                    }`}
                  >
                    {isCompleted
                      ? 'Completed'
                      : isCurrent
                        ? 'Current Stage'
                        : node.status === 'upcoming'
                          ? 'In Progress'
                          : 'Locked'}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <TierEmblem tier={node.tier} active={isActiveTier} />
                  <div className="min-w-0">
                    <div className="text-sm font-display font-bold text-slate-900">
                      {TIER_META[node.tier].label}
                    </div>
                    <div className="text-xs font-semibold text-slate-600">
                      {node.levelTitle}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-600 mt-3 leading-relaxed">
                  {node.subtitle}
                </p>

                <div className="mt-3 pt-2.5 border-t border-slate-200/70 flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                  <span>
                    Tier badges: {node.unlockedInTier}/{node.totalInTier}
                  </span>
                  <span className="font-semibold">
                    {node.requiredTotalBadges}+ total
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export const RecentUnlockedBadgesSection: React.FC<AchievementsSectionProps> = ({
  summary,
  onNavigate,
}) => {
  const [inspectedBadge, setInspectedBadge] =
    useState<ComputedAchievement | null>(null);

  return (
    <>
      <section
        aria-labelledby="recent-unlocked-heading"
        className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="recent-unlocked-heading"
              className="text-lg font-display font-bold text-slate-900"
            >
              Recent Unlocked Badges
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Your latest earned milestones in chronological order.
            </p>
          </div>
          {summary.recentUnlockedBadges.length > 0 && (
            <span className="text-xs font-mono font-semibold text-[#1E3A8A] tabular-nums">
              {summary.recentUnlockedBadges.length} unlocked
            </span>
          )}
        </div>

        {summary.recentUnlockedBadges.length === 0 ? (
          <div className="rounded-xl bg-[#F4F8FD] border border-dashed border-blue-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Award className="w-5 h-5 text-[#1E3A8A] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Your Trophy Case Awaits
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Complete your first Individual or Group Speaking session to earn First Words, First Spark, and First Assessment.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('practice')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#A7F3D0]" />
              <span>Start First Practice</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {summary.recentUnlockedBadges.slice(0, 6).map((badge) => {
              const theme = TIER_VISUAL_THEMES[badge.tier];
              return (
                <button
                  key={badge.id}
                  type="button"
                  onClick={() => setInspectedBadge(badge)}
                  className={`flex items-center gap-3.5 p-3.5 rounded-xl border text-left transition-all hover:-translate-y-0.5 ${theme.cardBg} ${theme.cardBorder}`}
                >
                  <BadgeArtwork
                    badgeId={badge.id}
                    tier={badge.tier}
                    unlocked
                    size="sm"
                    showRibbons={false}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold text-slate-500">
                      {theme.label} ·{' '}
                      {badge.unlockedAt
                        ? formatShortDate(badge.unlockedAt)
                        : 'Unlocked'}
                    </div>
                    <div className="text-sm font-display font-bold text-slate-900 truncate">
                      {badge.name}
                    </div>
                    <div className="text-xs text-slate-600 truncate">
                      {badge.requirementText}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>
        )}
      </section>

      <BadgeDetailModal
        badge={inspectedBadge}
        nextRecommendation={summary.nextBadgeToUnlock}
        onClose={() => setInspectedBadge(null)}
        onSelectBadge={(next) => setInspectedBadge(next)}
        onNavigate={onNavigate}
      />
    </>
  );
};
