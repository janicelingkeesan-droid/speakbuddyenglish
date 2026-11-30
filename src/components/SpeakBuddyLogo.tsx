import React from 'react';

interface SpeakBuddyLogoProps {
  compact?: boolean;
  darkSurface?: boolean;
}

export const SpeakBuddyLogo: React.FC<SpeakBuddyLogoProps> = ({
  compact = false,
  darkSurface = false,
}) => {
  return (
    <div className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <div
        className={`relative flex items-center justify-center rounded-xl ${
          compact ? 'w-9 h-9' : 'w-10 h-10'
        } ${
          darkSurface
            ? 'bg-white/10 border border-white/20'
            : 'bg-[#1E3A8A] shadow-sm'
        }`}
        aria-hidden="true"
      >
        <svg
          width={compact ? 20 : 22}
          height={compact ? 20 : 22}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M4 6.5C4 5.11929 5.11929 4 6.5 4H17.5C18.8807 4 20 5.11929 20 6.5V14.5C20 15.8807 18.8807 17 17.5 17H9.5L5 20.5V17H6.5C5.11929 17 4 15.8807 4 14.5V6.5Z"
            fill="#FFFFFF"
            fillOpacity="0.16"
            stroke="#FFFFFF"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 10.5H15.5"
            stroke="#A7F3D0"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M8.5 7.75H12.5"
            stroke="#FFFFFF"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
        <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#10B981] border-2 border-white" />
      </div>

      <span
        className={`font-display font-bold tracking-tight whitespace-nowrap ${
          compact ? 'text-lg' : 'text-xl'
        } ${darkSurface ? 'text-white' : 'text-[#1E3A8A]'}`}
      >
        Speak<span className={darkSurface ? 'text-[#A7F3D0]' : 'text-[#10B981]'}>Buddy</span>
      </span>
    </div>
  );
};
