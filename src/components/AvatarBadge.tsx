import React from 'react';
import { AvailabilityStatus, AvatarId } from '../types';

export const AVATAR_PRESETS: Array<{
  id: AvatarId;
  label: string;
  bgClass: string;
  textClass: string;
  ringClass: string;
}> = [
  {
    id: 'navy-owl',
    label: 'Navy Crest',
    bgClass: 'bg-[#1E3A8A]',
    textClass: 'text-white',
    ringClass: 'ring-[#1E3A8A]/20',
  },
  {
    id: 'mint-wave',
    label: 'Mint Breeze',
    bgClass: 'bg-[#10B981]',
    textClass: 'text-white',
    ringClass: 'ring-[#10B981]/25',
  },
  {
    id: 'sky-spark',
    label: 'Sky Focus',
    bgClass: 'bg-sky-600',
    textClass: 'text-white',
    ringClass: 'ring-sky-600/20',
  },
  {
    id: 'amber-sun',
    label: 'Warm Amber',
    bgClass: 'bg-amber-500',
    textClass: 'text-white',
    ringClass: 'ring-amber-500/25',
  },
  {
    id: 'indigo-book',
    label: 'Scholar Indigo',
    bgClass: 'bg-indigo-600',
    textClass: 'text-white',
    ringClass: 'ring-indigo-600/20',
  },
  {
    id: 'emerald-leaf',
    label: 'Sage Mint',
    bgClass: 'bg-emerald-700',
    textClass: 'text-[#A7F3D0]',
    ringClass: 'ring-emerald-700/20',
  },
];

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

interface AvatarBadgeProps {
  name: string;
  avatarId?: AvatarId;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  availability?: AvailabilityStatus;
}

export const AvatarBadge: React.FC<AvatarBadgeProps> = ({
  name,
  avatarId = 'navy-owl',
  size = 'md',
  availability,
}) => {
  const preset =
    AVATAR_PRESETS.find((p) => p.id === avatarId) ?? AVATAR_PRESETS[0];

  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 text-xs rounded-xl'
      : size === 'lg'
        ? 'w-14 h-14 text-lg rounded-2xl'
        : size === 'xl'
          ? 'w-16 h-16 text-xl rounded-2xl'
          : 'w-10 h-10 text-sm rounded-xl';

  const dotColor =
    availability === 'online'
      ? 'bg-[#10B981]'
      : availability === 'practicing'
        ? 'bg-amber-400'
        : 'bg-slate-400';

  return (
    <div
      className={`relative inline-flex items-center justify-center font-display font-bold select-none shrink-0 ring-2 ${preset.bgClass} ${preset.textClass} ${preset.ringClass} ${sizeClass}`}
    >
      <span>{getInitials(name)}</span>
      {availability && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${dotColor}`}
          title={`Status: ${availability}`}
        />
      )}
    </div>
  );
};
