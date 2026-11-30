import React from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { ComputedAchievement } from '../types';
import { BadgeArtwork, TIER_VISUAL_THEMES } from './BadgeArtwork';

interface AchievementUnlockPopupProps {
  badge: ComputedAchievement | null;
  queueTotal: number;
  onContinue: (badge: ComputedAchievement) => void;
}

export const AchievementUnlockPopup: React.FC<AchievementUnlockPopupProps> = ({
  badge,
  queueTotal,
  onContinue,
}) => {
  if (!badge) return null;

  const theme = TIER_VISUAL_THEMES[badge.tier];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unlock-popup-heading"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="relative w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden text-center"
      >
        {/* Celebratory Banner Backdrop */}
        <div className={`relative px-6 pt-8 pb-6 ${theme.cardBg} border-b border-slate-100`}>
          <motion.div
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.08, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="relative inline-flex items-center justify-center"
          >
            <div
              className="absolute -inset-4 rounded-full opacity-45 blur-xl pointer-events-none"
              style={{
                background: `radial-gradient(circle, ${theme.outerRimMid} 0%, transparent 70%)`,
              }}
            />
            <BadgeArtwork
              badgeId={badge.id}
              tier={badge.tier}
              unlocked
              size="xl"
            />
          </motion.div>

          <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#1E3A8A]">
            <Sparkles className="w-3.5 h-3.5 text-[#10B981]" />
            <span>NEW ACHIEVEMENT UNLOCKED!</span>
          </div>

          <h2
            id="unlock-popup-heading"
            className="text-2xl font-display font-bold text-slate-900 mt-1.5"
          >
            {badge.name}
          </h2>

          <div className="text-xs font-semibold text-slate-600 mt-1">
            {theme.label} Tier · {theme.levelTitle}
            {queueTotal > 1 ? ` · 1 of ${queueTotal} unlocked` : ''}
          </div>
        </div>

        {/* Message & Continue Button */}
        <div className="p-6 space-y-5">
          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-slate-900">
              You&apos;ve earned the {badge.name} badge!
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your dedication is paying off. {badge.description}
            </p>
          </div>

          <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-2.5 flex items-center justify-center gap-2 text-xs font-semibold text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
            <span>{badge.requirementText}</span>
          </div>

          <button
            type="button"
            onClick={() => onContinue(badge)}
            className="w-full py-3 px-6 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-offset-2"
          >
            Continue
          </button>
        </div>
      </motion.div>
    </div>
  );
};
