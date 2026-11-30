import React, { useId } from 'react';
import { AchievementTier } from '../types';

export interface TierVisualTheme {
  tier: AchievementTier;
  label: string;
  levelTitle: string;
  outerRimStart: string;
  outerRimMid: string;
  outerRimEnd: string;
  innerPlateStart: string;
  innerPlateEnd: string;
  highlight: string;
  emblemStroke: string;
  ribbonColor: string;
  ribbonAccent: string;
  cardBg: string;
  cardBorder: string;
  glowShadow: string;
  textAccent: string;
  barFill: string;
}

export const TIER_VISUAL_THEMES: Record<AchievementTier, TierVisualTheme> = {
  bronze: {
    tier: 'bronze',
    label: 'Bronze',
    levelTitle: 'Beginner',
    outerRimStart: '#F6C690',
    outerRimMid: '#CD7F32',
    outerRimEnd: '#78350F',
    innerPlateStart: '#92400E',
    innerPlateEnd: '#451A03',
    highlight: '#FEF3C7',
    emblemStroke: '#FDE68A',
    ribbonColor: '#B45309',
    ribbonAccent: '#F59E0B',
    cardBg: 'bg-gradient-to-br from-amber-50/90 via-white to-orange-50/70',
    cardBorder: 'border-amber-200/90',
    glowShadow: 'shadow-[0_10px_28px_-10px_rgba(180,83,9,0.28)]',
    textAccent: 'text-amber-900',
    barFill: 'bg-gradient-to-r from-amber-600 to-orange-500',
  },
  silver: {
    tier: 'silver',
    label: 'Silver',
    levelTitle: 'Rising Star',
    outerRimStart: '#F8FAFC',
    outerRimMid: '#94A3B8',
    outerRimEnd: '#475569',
    innerPlateStart: '#334155',
    innerPlateEnd: '#0F172A',
    highlight: '#FFFFFF',
    emblemStroke: '#E2E8F0',
    ribbonColor: '#1E3A8A',
    ribbonAccent: '#60A5FA',
    cardBg: 'bg-gradient-to-br from-slate-50 via-white to-blue-50/60',
    cardBorder: 'border-slate-300/90',
    glowShadow: 'shadow-[0_10px_28px_-10px_rgba(71,85,105,0.28)]',
    textAccent: 'text-slate-800',
    barFill: 'bg-gradient-to-r from-slate-600 to-blue-700',
  },
  gold: {
    tier: 'gold',
    label: 'Gold',
    levelTitle: 'Outstanding',
    outerRimStart: '#FEF08A',
    outerRimMid: '#F59E0B',
    outerRimEnd: '#92400E',
    innerPlateStart: '#B45309',
    innerPlateEnd: '#451A03',
    highlight: '#FFFBEB',
    emblemStroke: '#FEF9C3',
    ribbonColor: '#1E3A8A',
    ribbonAccent: '#FBBF24',
    cardBg: 'bg-gradient-to-br from-amber-50 via-white to-yellow-50/80',
    cardBorder: 'border-amber-300',
    glowShadow: 'shadow-[0_12px_32px_-10px_rgba(245,158,11,0.36)]',
    textAccent: 'text-amber-950',
    barFill: 'bg-gradient-to-r from-amber-500 to-yellow-500',
  },
  platinum: {
    tier: 'platinum',
    label: 'Platinum',
    levelTitle: 'Expert',
    outerRimStart: '#EFF6FF',
    outerRimMid: '#3B82F6',
    outerRimEnd: '#1E3A8A',
    innerPlateStart: '#1E3A8A',
    innerPlateEnd: '#0F172A',
    highlight: '#DBEAFE',
    emblemStroke: '#A7F3D0',
    ribbonColor: '#10B981',
    ribbonAccent: '#93C5FD',
    cardBg: 'bg-gradient-to-br from-blue-50/90 via-white to-emerald-50/60',
    cardBorder: 'border-blue-300',
    glowShadow: 'shadow-[0_12px_34px_-10px_rgba(30,58,138,0.34)]',
    textAccent: 'text-[#1E3A8A]',
    barFill: 'bg-gradient-to-r from-[#1E3A8A] to-[#10B981]',
  },
  diamond: {
    tier: 'diamond',
    label: 'Diamond',
    levelTitle: 'Master',
    outerRimStart: '#A7F3D0',
    outerRimMid: '#10B981',
    outerRimEnd: '#5B21B6',
    innerPlateStart: '#312E81',
    innerPlateEnd: '#064E3B',
    highlight: '#ECFEFF',
    emblemStroke: '#A7F3D0',
    ribbonColor: '#6D28D9',
    ribbonAccent: '#10B981',
    cardBg: 'bg-gradient-to-br from-emerald-50/90 via-white to-violet-50/80',
    cardBorder: 'border-emerald-300',
    glowShadow: 'shadow-[0_14px_36px_-10px_rgba(16,185,129,0.38)]',
    textAccent: 'text-violet-950',
    barFill: 'bg-gradient-to-r from-[#10B981] via-blue-600 to-violet-600',
  },
};

function renderBadgeCenterMotif(
  badgeId: string,
  strokeColor: string,
  highlightColor: string
) {
  switch (badgeId) {
    // A. Speaking Practice Milestones
    case 'first-words':
      return (
        <g>
          <rect
            x="43"
            y="29"
            width="14"
            height="24"
            rx="7"
            fill={highlightColor}
            fillOpacity="0.22"
            stroke={strokeColor}
            strokeWidth="2.4"
          />
          <path
            d="M36 46C36 53.7 42.3 60 50 60C57.7 60 64 53.7 64 46"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M50 60V69M43 69H57"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M29 41C27.2 44.2 27.2 47.8 29 51M71 41C72.8 44.2 72.8 47.8 71 51"
            stroke={highlightColor}
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );

    case 'getting-started':
      return (
        <g>
          <path
            d="M31 37C31 33.7 33.7 31 37 31H57C60.3 31 63 33.7 63 37V49C63 52.3 60.3 55 57 55H44L35 63V55C32.8 54.4 31 52 31 49V37Z"
            fill={highlightColor}
            fillOpacity="0.22"
            stroke={strokeColor}
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path
            d="M42 41H52M42 47H49"
            stroke={highlightColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M57 59H65C67.8 59 70 56.8 70 54V43"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );

    case 'consistent-speaker':
      return (
        <g>
          <circle
            cx="50"
            cy="50"
            r="19"
            stroke={strokeColor}
            strokeWidth="1.8"
            strokeDasharray="4 3"
            fill="none"
          />
          <path
            d="M34 50V46M40 54V42M46 59V36M52 56V40M58 61V34M64 53V43"
            stroke={highlightColor}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </g>
      );

    case 'confident-communicator':
      return (
        <g>
          <path
            d="M50 28L67 35V49C67 59.5 59.6 67.6 50 71C40.4 67.6 33 59.5 33 49V35L50 28Z"
            fill={highlightColor}
            fillOpacity="0.18"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M50 38L53.2 44.5L60.4 45.5L55.2 50.6L56.4 57.7L50 54.3L43.6 57.7L44.8 50.6L39.6 45.5L46.8 44.5L50 38Z"
            fill={highlightColor}
            stroke={strokeColor}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </g>
      );

    case 'speaking-champion':
      return (
        <g>
          <path
            d="M36 33H64V45C64 53 57.7 59 50 59C42.3 59 36 53 36 45V33Z"
            fill={highlightColor}
            fillOpacity="0.24"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M36 37H30C30 43.5 32.5 47.5 36.5 48.5M64 37H70C70 43.5 67.5 47.5 63.5 48.5"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M50 59V66M41 67H59"
            stroke={highlightColor}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M50 39L52 43.2L56.5 43.8L53.2 47L54 51.5L50 49.3L46 51.5L46.8 47L43.5 43.8L48 43.2L50 39Z"
            fill={highlightColor}
          />
        </g>
      );

    // B. Group Speaking Achievements
    case 'team-player':
      return (
        <g>
          <circle cx="41" cy="41" r="6" fill={highlightColor} fillOpacity="0.3" stroke={strokeColor} strokeWidth="2.2" />
          <circle cx="59" cy="41" r="6" fill={highlightColor} fillOpacity="0.3" stroke={strokeColor} strokeWidth="2.2" />
          <path
            d="M30 62C30 55.8 34.8 52 41 52C44.8 52 47.9 53.4 50 55.9C52.1 53.4 55.2 52 59 52C65.2 52 70 55.8 70 62"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );

    case 'social-speaker':
      return (
        <g>
          <circle cx="50" cy="34" r="5" fill={highlightColor} stroke={strokeColor} strokeWidth="2" />
          <circle cx="34" cy="59" r="5" fill={highlightColor} stroke={strokeColor} strokeWidth="2" />
          <circle cx="66" cy="59" r="5" fill={highlightColor} stroke={strokeColor} strokeWidth="2" />
          <path
            d="M46.5 38.5L36.5 54M53.5 38.5L63.5 54M39 59H61"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="50" cy="51" r="4.2" fill={highlightColor} fillOpacity="0.45" />
        </g>
      );

    case 'discussion-pro':
      return (
        <g>
          <path
            d="M32 39L39 48L50 34L61 48L68 39L64 60H36L32 39Z"
            fill={highlightColor}
            fillOpacity="0.22"
            stroke={strokeColor}
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path
            d="M36 65H64"
            stroke={highlightColor}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <circle cx="50" cy="32" r="2.2" fill={highlightColor} />
        </g>
      );

    case 'collaboration-master':
      return (
        <g>
          <circle cx="50" cy="50" r="18" stroke={strokeColor} strokeWidth="2" fill={highlightColor} fillOpacity="0.14" />
          <path
            d="M50 30L54.8 45.2L70 50L54.8 54.8L50 70L45.2 54.8L30 50L45.2 45.2L50 30Z"
            fill={highlightColor}
            fillOpacity="0.35"
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="50" cy="50" r="4.5" fill={highlightColor} />
        </g>
      );

    // C. Daily Streak Achievements
    case 'first-spark':
      return (
        <g>
          <path
            d="M52 28C55 36 64 41 64 51C64 59.5 57.7 66 50 66C42.3 66 36 59.5 36 51C36 45 39.2 40.2 42.8 36.8C43.2 41 45.8 43.2 47.6 43.6C46.8 38.2 48.8 32.5 52 28Z"
            fill={highlightColor}
            fillOpacity="0.28"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M50 47C52.5 50 54 52.5 54 55.5C54 58.2 52.2 60 50 60C47.8 60 46 58.2 46 55.5C46 52.8 47.8 49.8 50 47Z"
            fill={highlightColor}
          />
        </g>
      );

    case 'three-day-streak':
      return (
        <g>
          <path
            d="M36 58L50 46L64 58M36 49L50 37L64 49M36 40L50 28L64 40"
            stroke={strokeColor}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M44 65H56"
            stroke={highlightColor}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      );

    case 'week-warrior':
      return (
        <g>
          <circle
            cx="50"
            cy="50"
            r="14"
            fill={highlightColor}
            fillOpacity="0.24"
            stroke={strokeColor}
            strokeWidth="2.3"
          />
          <path
            d="M50 27V32M50 68V73M27 50H32M68 50H73M34 34L38 38M62 62L66 66M66 34L62 38M38 62L34 66"
            stroke={highlightColor}
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M46 43H55L48.5 58"
            stroke={strokeColor}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </g>
      );

    case 'two-week-champion':
      return (
        <g>
          <path
            d="M32 45L48 31L54 44L68 35L56 64H38L32 45Z"
            fill={highlightColor}
            fillOpacity="0.24"
            stroke={strokeColor}
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path
            d="M43 52L49 44L52 50L59 42"
            stroke={highlightColor}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </g>
      );

    case 'monthly-legend':
      return (
        <g>
          <path
            d="M50 26L68 41L60 66H40L32 41L50 26Z"
            fill={highlightColor}
            fillOpacity="0.24"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M33 41H67M40 66L50 41L60 66M50 26V41"
            stroke={highlightColor}
            strokeWidth="1.9"
            strokeLinejoin="round"
            fill="none"
          />
        </g>
      );

    // D. Performance Achievements
    case 'first-assessment':
      return (
        <g>
          <polygon
            points="50,28 67,38 67,58 50,68 33,58 33,38"
            fill={highlightColor}
            fillOpacity="0.22"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M42 49L47.5 54.5L59 42.5"
            stroke={highlightColor}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </g>
      );

    case 'rising-confidence':
      return (
        <g>
          <rect x="34" y="54" width="7" height="11" rx="2" fill={highlightColor} fillOpacity="0.5" stroke={strokeColor} strokeWidth="1.6" />
          <rect x="46.5" y="45" width="7" height="20" rx="2" fill={highlightColor} fillOpacity="0.65" stroke={strokeColor} strokeWidth="1.6" />
          <rect x="59" y="35" width="7" height="30" rx="2" fill={highlightColor} fillOpacity="0.85" stroke={strokeColor} strokeWidth="1.6" />
          <path
            d="M33 44L47 34L63 29"
            stroke={highlightColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );

    case 'high-achiever':
      return (
        <g>
          <path
            d="M31 61L44 38L52 49L59 35L69 61H31Z"
            fill={highlightColor}
            fillOpacity="0.24"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M59 27V33M56 30H62"
            stroke={highlightColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </g>
      );

    case 'excellence-award':
      return (
        <g>
          <circle cx="50" cy="45" r="14" fill={highlightColor} fillOpacity="0.22" stroke={strokeColor} strokeWidth="2.3" />
          <path
            d="M43 56L39 70L50 64L61 70L57 56"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinejoin="round"
            fill={highlightColor}
            fillOpacity="0.18"
          />
          <path
            d="M50 37L52.4 42L57.8 42.7L53.8 46.5L54.8 51.8L50 49.2L45.2 51.8L46.2 46.5L42.2 42.7L47.6 42L50 37Z"
            fill={highlightColor}
          />
        </g>
      );

    case 'perfect-progress':
    default:
      return (
        <g>
          <polygon
            points="39,32 61,32 71,44 50,69 29,44"
            fill={highlightColor}
            fillOpacity="0.28"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M29 44H71M39 32L44 44L50 69L56 44L61 32M44 44L50 32L56 44"
            stroke={highlightColor}
            strokeWidth="1.8"
            strokeLinejoin="round"
            fill="none"
          />
        </g>
      );
  }
}

interface BadgeArtworkProps {
  badgeId: string;
  tier: AchievementTier;
  unlocked: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showRibbons?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<BadgeArtworkProps['size']>, string> = {
  sm: 'w-14 h-14',
  md: 'w-20 h-20',
  lg: 'w-24 h-24',
  xl: 'w-32 h-32',
};

export const BadgeArtwork: React.FC<BadgeArtworkProps> = ({
  badgeId,
  tier,
  unlocked,
  size = 'lg',
  showRibbons = true,
}) => {
  const uid = useId().replace(/:/g, '');
  const theme = TIER_VISUAL_THEMES[tier];

  const outerRimStart = unlocked ? theme.outerRimStart : '#E2E8F0';
  const outerRimMid = unlocked ? theme.outerRimMid : '#94A3B8';
  const outerRimEnd = unlocked ? theme.outerRimEnd : '#475569';
  const innerStart = unlocked ? theme.innerPlateStart : '#334155';
  const innerEnd = unlocked ? theme.innerPlateEnd : '#1E293B';
  const emblemStroke = unlocked ? theme.emblemStroke : '#94A3B8';
  const highlight = unlocked ? theme.highlight : '#CBD5E1';
  const ribbonColor = unlocked ? theme.ribbonColor : '#64748B';
  const ribbonAccent = unlocked ? theme.ribbonAccent : '#94A3B8';

  const outerGradId = `rim-${uid}`;
  const innerGradId = `plate-${uid}`;
  const sheenGradId = `sheen-${uid}`;

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${SIZE_CLASSES[size]}`}
      aria-hidden="true"
    >
      {unlocked && (
        <div
          className="absolute inset-1 rounded-full blur-md opacity-45 pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${theme.outerRimMid} 0%, transparent 72%)`,
          }}
        />
      )}
      <svg
        viewBox="0 0 100 108"
        className={`relative w-full h-full drop-shadow-sm ${
          unlocked ? '' : 'opacity-70 saturate-50'
        }`}
      >
        <defs>
          <linearGradient id={outerGradId} x1="15%" y1="10%" x2="85%" y2="90%">
            <stop offset="0%" stopColor={outerRimStart} />
            <stop offset="50%" stopColor={outerRimMid} />
            <stop offset="100%" stopColor={outerRimEnd} />
          </linearGradient>
          <radialGradient id={innerGradId} cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor={innerStart} />
            <stop offset="100%" stopColor={innerEnd} />
          </radialGradient>
          <linearGradient id={sheenGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Bottom Award Ribbons */}
        {showRibbons && (
          <g>
            <path d="M31 74L23 102L36 95L44 103L48 77Z" fill={ribbonColor} />
            <path d="M69 74L77 102L64 95L56 103L52 77Z" fill={ribbonColor} />
            <path d="M33 76L27 98L33 95L38 78Z" fill={ribbonAccent} fillOpacity="0.65" />
            <path d="M67 76L73 98L67 95L62 78Z" fill={ribbonAccent} fillOpacity="0.65" />
          </g>
        )}

        {/* Scalloped 3D Metallic Medallion Rim */}
        <circle cx="50" cy="49" r="41" fill={`url(#${outerGradId})`} />
        <circle
          cx="50"
          cy="49"
          r="37.5"
          fill="none"
          stroke={highlight}
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeDasharray="3 3"
        />

        {/* Recessed Inner Medallion Plate */}
        <circle cx="50" cy="49" r="33" fill={`url(#${innerGradId})`} />
        <circle
          cx="50"
          cy="49"
          r="30"
          fill="none"
          stroke={emblemStroke}
          strokeOpacity="0.35"
          strokeWidth="1"
        />

        {/* Top Specular Glass Sheen */}
        <path
          d="M22 44C24 27 36 18 50 18C64 18 76 27 78 44C69 36 60 33 50 33C40 33 31 36 22 44Z"
          fill={`url(#${sheenGradId})`}
        />

        {/* Unique Center Illustration */}
        {renderBadgeCenterMotif(badgeId, emblemStroke, highlight)}

        {/* Locked State Overlay */}
        {!unlocked && (
          <g>
            <circle
              cx="74"
              cy="72"
              r="14"
              fill="#0F172A"
              stroke="#CBD5E1"
              strokeWidth="2"
            />
            <path
              d="M70 71V68.5C70 66.3 71.8 64.5 74 64.5C76.2 64.5 78 66.3 78 68.5V71"
              stroke="#E2E8F0"
              strokeWidth="2"
              strokeLinecap="round"
              fill="none"
            />
            <rect
              x="68"
              y="71"
              width="12"
              height="9"
              rx="2.2"
              fill="#E2E8F0"
            />
          </g>
        )}
      </svg>
    </div>
  );
};

export const TierEmblem: React.FC<{
  tier: AchievementTier;
  active: boolean;
}> = ({ tier, active }) => {
  const tierBadgeSample: Record<AchievementTier, string> = {
    bronze: 'first-words',
    silver: 'consistent-speaker',
    gold: 'confident-communicator',
    platinum: 'speaking-champion',
    diamond: 'perfect-progress',
  };

  return (
    <BadgeArtwork
      badgeId={tierBadgeSample[tier]}
      tier={tier}
      unlocked={active}
      size="sm"
      showRibbons={false}
    />
  );
};
