import {
  AchievementCategory,
  AchievementDefinition,
  AchievementJourneyMilestone,
  AchievementRecord,
  AchievementSummary,
  AchievementTier,
  ComputedAchievement,
  GroupAttemptRecord,
  GroupSessionRecord,
  PracticeAttempt,
} from '../types';

export const TIER_META: Record<
  AchievementTier,
  {
    tier: AchievementTier;
    label: string;
    levelTitle: string;
    subtitle: string;
    rank: number;
    requiredTotalBadges: number;
    requireTierBadge: boolean;
  }
> = {
  bronze: {
    tier: 'bronze',
    label: 'Bronze',
    levelTitle: 'Beginner',
    subtitle: 'First steps into confident MUET speaking',
    rank: 1,
    requiredTotalBadges: 2,
    requireTierBadge: true,
  },
  silver: {
    tier: 'silver',
    label: 'Silver',
    levelTitle: 'Rising Star',
    subtitle: 'Building steady speaking habits & teamwork',
    rank: 2,
    requiredTotalBadges: 6,
    requireTierBadge: true,
  },
  gold: {
    tier: 'gold',
    label: 'Gold',
    levelTitle: 'Outstanding',
    subtitle: 'Consistent streaks & high-scoring fluency',
    rank: 3,
    requiredTotalBadges: 10,
    requireTierBadge: true,
  },
  platinum: {
    tier: 'platinum',
    label: 'Platinum',
    levelTitle: 'Expert',
    subtitle: 'Commanding individual & group articulation',
    rank: 4,
    requiredTotalBadges: 14,
    requireTierBadge: true,
  },
  diamond: {
    tier: 'diamond',
    label: 'Diamond',
    levelTitle: 'Master',
    subtitle: 'Pinnacle MUET Speaking discipline & mastery',
    rank: 5,
    requiredTotalBadges: 18,
    requireTierBadge: true,
  },
};

export const ACHIEVEMENT_TIER_ORDER: AchievementTier[] = [
  'bronze',
  'silver',
  'gold',
  'platinum',
  'diamond',
];

export const ACHIEVEMENT_CATEGORIES: Array<{
  id: 'all' | AchievementCategory;
  label: string;
}> = [
  { id: 'all', label: 'All Badges' },
  { id: 'practice', label: 'Speaking Practice' },
  { id: 'group', label: 'Group Speaking' },
  { id: 'streak', label: 'Daily Streaks' },
  { id: 'performance', label: 'Performance' },
];

export const ACHIEVEMENT_CATALOG: AchievementDefinition[] = [
  // A. Speaking Practice Milestones
  {
    id: 'first-words',
    name: 'First Words',
    description:
      'Step up to the microphone and deliver your very first complete individual MUET response.',
    requirementText: 'Complete 1 valid Individual Speaking practice.',
    category: 'practice',
    tier: 'bronze',
    target: 1,
    unitSingular: 'practice',
    unitPlural: 'practices',
    sortOrder: 1,
  },
  {
    id: 'getting-started',
    name: 'Getting Started',
    description:
      'Turn initial momentum into a solid foundation across solo and peer speaking sessions.',
    requirementText: 'Complete 5 valid speaking practices.',
    category: 'practice',
    tier: 'bronze',
    target: 5,
    unitSingular: 'practice',
    unitPlural: 'practices',
    sortOrder: 2,
  },
  {
    id: 'consistent-speaker',
    name: 'Consistent Speaker',
    description:
      'Your speaking cadence and confidence grow noticeably stronger with ten completed practices.',
    requirementText: 'Complete 10 valid speaking practices.',
    category: 'practice',
    tier: 'silver',
    target: 10,
    unitSingular: 'practice',
    unitPlural: 'practices',
    sortOrder: 3,
  },
  {
    id: 'confident-communicator',
    name: 'Confident Communicator',
    description:
      'Twenty-five valid practices prove you can structure clear, spontaneous arguments on demand.',
    requirementText: 'Complete 25 valid speaking practices.',
    category: 'practice',
    tier: 'gold',
    target: 25,
    unitSingular: 'practice',
    unitPlural: 'practices',
    sortOrder: 4,
  },
  {
    id: 'speaking-champion',
    name: 'Speaking Champion',
    description:
      'Fifty completed speaking practices mark true dedication to articulate English fluency.',
    requirementText: 'Complete 50 valid speaking practices.',
    category: 'practice',
    tier: 'platinum',
    target: 50,
    unitSingular: 'practice',
    unitPlural: 'practices',
    sortOrder: 5,
  },

  // B. Group Speaking Achievements
  {
    id: 'team-player',
    name: 'Team Player',
    description:
      'Never speak alone—join your first collaborative MUET discussion and contribute real ideas.',
    requirementText: 'Complete 1 valid Group Speaking session.',
    category: 'group',
    tier: 'bronze',
    target: 1,
    unitSingular: 'group session',
    unitPlural: 'group sessions',
    sortOrder: 6,
  },
  {
    id: 'social-speaker',
    name: 'Social Speaker',
    description:
      'Engage actively across five peer discussions, building rapport and responsive turn-taking.',
    requirementText: 'Complete 5 valid Group Speaking sessions.',
    category: 'group',
    tier: 'silver',
    target: 5,
    unitSingular: 'group session',
    unitPlural: 'group sessions',
    sortOrder: 7,
  },
  {
    id: 'discussion-pro',
    name: 'Discussion Pro',
    description:
      'Guide teammates through ten structured discussions with balanced viewpoints and clarity.',
    requirementText: 'Complete 10 valid Group Speaking sessions.',
    category: 'group',
    tier: 'gold',
    target: 10,
    unitSingular: 'group session',
    unitPlural: 'group sessions',
    sortOrder: 8,
  },
  {
    id: 'collaboration-master',
    name: 'Collaboration Master',
    description:
      'Master interactive MUET Part 2 discussions across twenty-five collaborative sessions.',
    requirementText: 'Complete 25 valid Group Speaking sessions.',
    category: 'group',
    tier: 'platinum',
    target: 25,
    unitSingular: 'group session',
    unitPlural: 'group sessions',
    sortOrder: 9,
  },

  // C. Daily Streak Achievements (Asia/Kuching timezone)
  {
    id: 'first-spark',
    name: 'First Spark',
    description:
      'Ignite your daily practice habit by completing your first active day in Asia/Kuching time.',
    requirementText: 'Practise for 1 day.',
    category: 'streak',
    tier: 'bronze',
    target: 1,
    unitSingular: 'day',
    unitPlural: 'days',
    sortOrder: 10,
  },
  {
    id: 'three-day-streak',
    name: 'Three-Day Streak',
    description:
      'Three consecutive days of speaking keep your vocabulary and pronunciation sharp.',
    requirementText: 'Practise for 3 consecutive days.',
    category: 'streak',
    tier: 'bronze',
    target: 3,
    unitSingular: 'day',
    unitPlural: 'days',
    sortOrder: 11,
  },
  {
    id: 'week-warrior',
    name: 'Week Warrior',
    description:
      'A full seven-day streak shows genuine commitment to daily MUET preparation.',
    requirementText: 'Practise for 7 consecutive days.',
    category: 'streak',
    tier: 'silver',
    target: 7,
    unitSingular: 'day',
    unitPlural: 'days',
    sortOrder: 12,
  },
  {
    id: 'two-week-champion',
    name: 'Two-Week Champion',
    description:
      'Fourteen unbroken days of practice build lasting fluency and automatic phrasing.',
    requirementText: 'Practise for 14 consecutive days.',
    category: 'streak',
    tier: 'gold',
    target: 14,
    unitSingular: 'day',
    unitPlural: 'days',
    sortOrder: 13,
  },
  {
    id: 'monthly-legend',
    name: 'Monthly Legend',
    description:
      'Thirty straight days of speaking excellence—an inspiring milestone of mastery.',
    requirementText: 'Practise for 30 consecutive days.',
    category: 'streak',
    tier: 'diamond',
    target: 30,
    unitSingular: 'day',
    unitPlural: 'days',
    sortOrder: 14,
  },

  // D. Performance Achievements (valid Gemini assessments only)
  {
    id: 'first-assessment',
    name: 'First Assessment',
    description:
      'Receive your first full AI speaking evaluation with fluency, grammar, and vocabulary scores.',
    requirementText: 'Receive the first valid AI speaking assessment.',
    category: 'performance',
    tier: 'bronze',
    target: 1,
    unitSingular: 'assessment',
    unitPlural: 'assessments',
    sortOrder: 15,
  },
  {
    id: 'rising-confidence',
    name: 'Rising Confidence',
    description:
      'Reach a valid AI speaking score of 60 or higher with clear, connected responses.',
    requirementText: 'Achieve a valid speaking score of 60 or above.',
    category: 'performance',
    tier: 'silver',
    target: 60,
    unitSingular: 'score',
    unitPlural: 'score',
    sortOrder: 16,
  },
  {
    id: 'high-achiever',
    name: 'High Achiever',
    description:
      'Achieve a valid AI speaking score of 75 or higher demonstrating strong CEFR B2 command.',
    requirementText: 'Achieve a valid speaking score of 75 or above.',
    category: 'performance',
    tier: 'gold',
    target: 75,
    unitSingular: 'score',
    unitPlural: 'score',
    sortOrder: 17,
  },
  {
    id: 'excellence-award',
    name: 'Excellence Award',
    description:
      'Earn a valid AI speaking score of 85 or higher with rich vocabulary and natural poise.',
    requirementText: 'Achieve a valid speaking score of 85 or above.',
    category: 'performance',
    tier: 'platinum',
    target: 85,
    unitSingular: 'score',
    unitPlural: 'score',
    sortOrder: 18,
  },
  {
    id: 'perfect-progress',
    name: 'Perfect Progress',
    description:
      'Achieve an elite valid AI speaking score of 90 or above—top-band MUET performance.',
    requirementText: 'Achieve a valid speaking score of 90 or above.',
    category: 'performance',
    tier: 'diamond',
    target: 90,
    unitSingular: 'score',
    unitPlural: 'score',
    sortOrder: 19,
  },
];

function isValidIndividualAttempt(attempt: PracticeAttempt, isDemo: boolean): boolean {
  if (!isDemo && attempt.isDemo) return false;
  if (!Number.isFinite(attempt.durationSeconds) || attempt.durationSeconds < 1) {
    return false;
  }
  if (!attempt.transcript || attempt.transcript.trim().length < 3) {
    return false;
  }
  if (!Number.isFinite(attempt.overallScore) || attempt.overallScore <= 0) {
    return false;
  }
  return true;
}

function isValidGroupAttempt(attempt: GroupAttemptRecord): boolean {
  if (!Number.isFinite(attempt.durationSeconds) || attempt.durationSeconds < 1) {
    return false;
  }
  if (!attempt.transcript || attempt.transcript.trim().length < 3) {
    return false;
  }
  if (
    !Number.isFinite(attempt.overallGroupScore) ||
    attempt.overallGroupScore <= 0
  ) {
    return false;
  }
  return true;
}

function isValidGeminiIndividual(attempt: PracticeAttempt, isDemo: boolean): boolean {
  if (!isValidIndividualAttempt(attempt, isDemo)) return false;
  if (isDemo) {
    return attempt.source === 'gemini' || attempt.source === 'demo';
  }
  return attempt.source === 'gemini';
}

function isValidGeminiGroup(attempt: GroupAttemptRecord): boolean {
  if (!isValidGroupAttempt(attempt)) return false;
  return attempt.source === 'gemini';
}

export interface ComputeAchievementInput {
  attempts: PracticeAttempt[];
  groupAttempts: GroupAttemptRecord[];
  groupSessions?: GroupSessionRecord[];
  currentStreak: number;
  longestStreak: number;
  totalActiveDays: number;
  persistedRecords?: Record<string, AchievementRecord>;
  seenPopupIds?: Set<string>;
  isDemo: boolean;
}

export function computeAchievementSummary(
  input: ComputeAchievementInput
): AchievementSummary {
  const {
    attempts,
    groupAttempts,
    groupSessions = [],
    currentStreak,
    longestStreak,
    totalActiveDays,
    persistedRecords = {},
    seenPopupIds = new Set<string>(),
    isDemo,
  } = input;

  const validIndividual = attempts
    .filter((a) => isValidIndividualAttempt(a, isDemo))
    .sort((a, b) => Date.parse(a.dateISO) - Date.parse(b.dateISO));

  const validGroup = isDemo
    ? groupSessions
        .filter((g) => g.turns.some((t) => t.speakerRole === 'you'))
        .map((g) => ({
          id: g.id,
          dateISO: g.completedAtISO,
          overallGroupScore: g.assessment.overallGroupScore,
          source: g.assessment.source === 'fallback' ? ('fallback' as const) : ('gemini' as const),
        }))
        .sort((a, b) => Date.parse(a.dateISO) - Date.parse(b.dateISO))
    : groupAttempts
        .filter(isValidGroupAttempt)
        .map((g) => ({
          id: g.id,
          dateISO: g.dateISO,
          overallGroupScore: g.overallGroupScore,
          source: g.source,
        }))
        .sort((a, b) => Date.parse(a.dateISO) - Date.parse(b.dateISO));

  const combinedChronological = [
    ...validIndividual.map((a) => ({ dateISO: a.dateISO })),
    ...validGroup.map((g) => ({ dateISO: g.dateISO })),
  ].sort((a, b) => Date.parse(a.dateISO) - Date.parse(b.dateISO));

  const geminiIndividual = validIndividual.filter((a) =>
    isValidGeminiIndividual(a, isDemo)
  );
  const geminiGroup = isDemo
    ? validGroup.filter((g) => g.source === 'gemini')
    : groupAttempts.filter(isValidGeminiGroup);

  const geminiScoredChronological = [
    ...geminiIndividual.map((a) => ({
      dateISO: a.dateISO,
      score: a.overallScore,
    })),
    ...geminiGroup.map((g) => ({
      dateISO: g.dateISO,
      score: g.overallGroupScore,
    })),
  ].sort((a, b) => Date.parse(a.dateISO) - Date.parse(b.dateISO));

  const bestGeminiScore =
    geminiScoredChronological.length > 0
      ? Math.max(...geminiScoredChronological.map((item) => item.score))
      : 0;

  const effectiveStreakDays = Math.max(
    0,
    currentStreak,
    longestStreak,
    totalActiveDays > 0 ? 1 : 0
  );

  const nowISO = new Date().toISOString();

  const computedList: ComputedAchievement[] = ACHIEVEMENT_CATALOG.map((def) => {
    const persisted = persistedRecords[def.id];
    let rawProgress = 0;
    let qualifyingDateISO: string | null = null;

    if (def.category === 'practice') {
      if (def.id === 'first-words') {
        rawProgress = validIndividual.length;
        if (validIndividual.length >= def.target) {
          qualifyingDateISO = validIndividual[def.target - 1]?.dateISO ?? nowISO;
        }
      } else {
        rawProgress = combinedChronological.length;
        if (combinedChronological.length >= def.target) {
          qualifyingDateISO =
            combinedChronological[def.target - 1]?.dateISO ?? nowISO;
        }
      }
    } else if (def.category === 'group') {
      rawProgress = validGroup.length;
      if (validGroup.length >= def.target) {
        qualifyingDateISO = validGroup[def.target - 1]?.dateISO ?? nowISO;
      }
    } else if (def.category === 'streak') {
      rawProgress =
        def.id === 'first-spark'
          ? Math.max(effectiveStreakDays, totalActiveDays > 0 ? 1 : 0)
          : effectiveStreakDays;
      if (rawProgress >= def.target) {
        qualifyingDateISO =
          combinedChronological[combinedChronological.length - 1]?.dateISO ?? nowISO;
      }
    } else if (def.category === 'performance') {
      if (def.id === 'first-assessment') {
        rawProgress = geminiScoredChronological.length;
        if (geminiScoredChronological.length >= 1) {
          qualifyingDateISO = geminiScoredChronological[0].dateISO;
        }
      } else {
        rawProgress = bestGeminiScore;
        const firstHit = geminiScoredChronological.find(
          (item) => item.score >= def.target
        );
        if (firstHit) {
          qualifyingDateISO = firstHit.dateISO;
        }
      }
    }

    const wasPreviouslyUnlocked = Boolean(persisted?.unlocked);
    const meetsRequirementNow = rawProgress >= def.target;
    const unlocked = wasPreviouslyUnlocked || meetsRequirementNow;

    const progress = unlocked
      ? def.target
      : Math.max(0, Math.min(def.target, Math.round(rawProgress)));
    const completionPercent = unlocked
      ? 100
      : Math.min(99, Math.round((progress / def.target) * 100));
    const remaining = unlocked ? 0 : Math.max(1, def.target - progress);

    let remainingLabel = 'Unlocked';
    if (!unlocked) {
      if (def.category === 'performance') {
        remainingLabel =
          def.id === 'first-assessment'
            ? 'Complete 1 valid AI speaking assessment to unlock'
            : bestGeminiScore > 0
              ? `${remaining} more points needed (best: ${bestGeminiScore}/${def.target})`
              : `Score ${def.target}+ on a valid AI assessment to unlock`;
      } else {
        const unit = remaining === 1 ? def.unitSingular : def.unitPlural;
        remainingLabel = `${remaining} more ${unit} to unlock`;
      }
    }

    const unlockedAt = unlocked
      ? persisted?.unlockedAt ?? qualifyingDateISO ?? nowISO
      : null;

    const celebrated = unlocked
      ? Boolean(persisted?.celebrated) || seenPopupIds.has(def.id)
      : false;

    return {
      ...def,
      unlocked,
      unlockedAt,
      progress,
      completionPercent,
      remaining,
      remainingLabel,
      celebrated,
    };
  });

  const unlockedList = computedList.filter((a) => a.unlocked);
  const unlockedCount = unlockedList.length;
  const totalCount = computedList.length;
  const completionPercentage =
    totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;

  // Determine Journey Milestones & Current Level
  const unlockedByTier: Record<AchievementTier, number> = {
    bronze: 0,
    silver: 0,
    gold: 0,
    platinum: 0,
    diamond: 0,
  };
  const totalByTier: Record<AchievementTier, number> = {
    bronze: 0,
    silver: 0,
    gold: 0,
    platinum: 0,
    diamond: 0,
  };
  for (const item of computedList) {
    totalByTier[item.tier] += 1;
    if (item.unlocked) unlockedByTier[item.tier] += 1;
  }

  let foundCurrent = false;
  let currentTier: AchievementTier = 'bronze';
  const journeyMilestones: AchievementJourneyMilestone[] =
    ACHIEVEMENT_TIER_ORDER.map((tier) => {
      const meta = TIER_META[tier];
      const unlockedInTier = unlockedByTier[tier];
      const totalInTier = totalByTier[tier];
      const completed =
        unlockedCount >= meta.requiredTotalBadges &&
        (!meta.requireTierBadge || unlockedInTier >= 1);

      let status: AchievementJourneyMilestone['status'];
      if (completed) {
        status = 'completed';
        currentTier = tier;
      } else if (!foundCurrent) {
        status = 'current';
        foundCurrent = true;
        currentTier = tier;
      } else {
        status = unlockedInTier > 0 ? 'upcoming' : 'locked';
      }

      return {
        tier,
        levelTitle: meta.levelTitle,
        subtitle: meta.subtitle,
        requiredTotalBadges: meta.requiredTotalBadges,
        requireTierBadge: meta.requireTierBadge,
        unlockedInTier,
        totalInTier,
        status,
      };
    });

  // If all milestones are completed, current tier is Diamond Master
  const currentMeta = TIER_META[currentTier];

  const lockedList = computedList.filter((a) => !a.unlocked);
  const nextBadgeToUnlock =
    lockedList.length > 0
      ? [...lockedList].sort((a, b) => {
          if (b.completionPercent !== a.completionPercent) {
            return b.completionPercent - a.completionPercent;
          }
          return a.sortOrder - b.sortOrder;
        })[0]
      : null;

  const recentUnlockedBadges = [...unlockedList].sort(
    (a, b) =>
      Date.parse(b.unlockedAt || '1970-01-01') -
      Date.parse(a.unlockedAt || '1970-01-01')
  );

  const newlyUnlockedQueue = computedList.filter(
    (a) => a.unlocked && !a.celebrated
  );

  return {
    achievements: computedList,
    unlockedCount,
    totalCount,
    completionPercentage,
    currentTier,
    currentLevelTitle: `${currentMeta.label} — ${currentMeta.levelTitle}`,
    currentLevelSubtitle: currentMeta.subtitle,
    nextBadgeToUnlock,
    journeyMilestones,
    recentUnlockedBadges,
    newlyUnlockedQueue,
    isDemo,
  };
}
