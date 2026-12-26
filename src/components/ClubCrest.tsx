import type { Team } from '../types/tournament';

interface ClubCrestProps {
  team: Pick<Team, 'clubInitials' | 'clubColor' | 'clubAccent' | 'clubName' | 'clubPhotoUrl'>;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_MAP = {
  sm: 'h-7 w-7 text-[10px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-14 w-14 text-base',
};

export function ClubCrest({ team, size = 'md' }: ClubCrestProps) {
  const dim = SIZE_MAP[size];

  if (team.clubPhotoUrl) {
    return (
      <img
        src={team.clubPhotoUrl}
        alt={`${team.clubName} crest`}
        referrerPolicy="no-referrer"
        className={`${dim} shrink-0 rounded-lg object-cover border border-white/10 bg-[#0B1120]`}
      />
    );
  }

  return (
    <div
      className={`${dim} relative shrink-0 flex items-center justify-center select-none`}
      aria-label={`${team.clubName} crest`}
    >
      <svg viewBox="0 0 48 54" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <path
          d="M24 2 L44 10 V27 C44 39 34.5 47.5 24 52 C13.5 47.5 4 39 4 27 V10 Z"
          fill="#0B1120"
          stroke={team.clubColor}
          strokeWidth="2.4"
        />
        <path
          d="M24 6 L40 12.5 V26.5 C40 36 32.5 43.2 24 47 C15.5 43.2 8 36 8 26.5 V12.5 Z"
          fill={team.clubColor}
          fillOpacity="0.14"
        />
        <path
          d="M12 18 H36"
          stroke={team.clubAccent}
          strokeOpacity="0.5"
          strokeWidth="1.2"
        />
      </svg>
      <span
        className="relative z-10 font-display font-bold tracking-tight leading-none"
        style={{ color: team.clubColor }}
      >
        {team.clubInitials}
      </span>
    </div>
  );
}
