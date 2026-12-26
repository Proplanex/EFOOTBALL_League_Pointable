import { Lock } from 'lucide-react';
import { ClubCrest } from './ClubCrest';
import { usePhotoZoom } from './PhotoZoom';
import { formatDhakaDateLabel } from '../lib/dhakaTime';
import type { MatchRecord, Team } from '../types/tournament';

interface MatchCardProps {
  match: MatchRecord;
  teamsById: Map<string, Team>;
  compact?: boolean;
}

export function MatchCard({ match, teamsById, compact = false }: MatchCardProps) {
  const { openZoom } = usePhotoZoom();
  const home = teamsById.get(match.homeTeamId);
  const away = teamsById.get(match.awayTeamId);
  if (!home || !away) return null;

  const isLive = match.matchStatus === 'Live';
  const isCompleted = match.matchStatus === 'Completed';
  const isKnockout = match.stage !== 'LEAGUE';

  return (
    <article
      className={`glass-panel rounded-xl border transition-colors duration-200 ${
        isLive
          ? 'border-[#00F0FF]/50 shadow-[0_0_24px_-12px_rgba(0,240,255,0.45)]'
          : isKnockout
            ? 'border-[#F5B700]/40'
            : 'border-white/[0.08] hover:border-white/20'
      } ${compact ? 'p-4' : 'p-5'}`}
    >
      <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
        <div className="flex items-center gap-2 min-w-0 font-mono-tabular">
          <span className="text-slate-300 font-medium">{match.matchId}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">
            {isKnockout
              ? match.stage === 'FINAL'
                ? 'Grand Final'
                : 'Semi-Final'
              : `Round ${match.roundNumber}`}
          </span>
          {!compact && (
            <>
              <span aria-hidden="true" className="hidden sm:inline">
                ·
              </span>
              <span className="hidden sm:inline">{formatDhakaDateLabel(match.matchDate)}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
          {isLive ? (
            <span className="flex items-center gap-1.5 text-[#00F0FF] font-semibold">
              <span className="h-2 w-2 rounded-full bg-[#00F0FF] animate-pulse" aria-hidden="true" />
              Live
            </span>
          ) : isCompleted ? (
            <span className="flex items-center gap-1 text-slate-300 font-medium">
              {match.isLocked && <Lock className="h-3 w-3 text-[#F5B700]" aria-hidden="true" />}
              Full Time
            </span>
          ) : (
            <span className="font-mono-tabular text-slate-300">{match.matchTime} BST</span>
          )}
        </div>
      </div>

      <div className={`grid grid-cols-[1fr_auto_1fr] items-center gap-3 ${compact ? 'mt-3.5' : 'mt-4'}`}>
        {/* Home Team */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() =>
              home.clubPhotoUrl && openZoom(home.clubPhotoUrl, `${home.clubName} Crest`)
            }
            className={`shrink-0 ${home.clubPhotoUrl ? 'cursor-pointer' : 'cursor-default'}`}
          >
            <ClubCrest team={home} size={compact ? 'sm' : 'md'} />
          </button>
          <div className="min-w-0">
            <p className="font-semibold text-slate-100 text-sm truncate">{home.clubName}</p>
            <p className="text-xs text-slate-400 truncate">{home.playerName}</p>
          </div>
        </div>

        {/* Scoreline */}
        <div className="text-center px-2.5">
          {isLive || isCompleted ? (
            <div
              className={`font-mono-tabular font-bold tracking-wider whitespace-nowrap ${
                isLive ? 'text-[#00F0FF] text-xl' : 'text-slate-100 text-xl'
              }`}
            >
              {match.homeScore ?? 0}
              <span className="text-slate-500 mx-1.5">–</span>
              {match.awayScore ?? 0}
            </div>
          ) : (
            <div className="font-mono-tabular text-xs font-medium text-slate-400 whitespace-nowrap">
              VS
            </div>
          )}
        </div>

        {/* Away Team */}
        <div className="flex items-center justify-end gap-2.5 min-w-0 text-right">
          <div className="min-w-0">
            <p className="font-semibold text-slate-100 text-sm truncate">{away.clubName}</p>
            <p className="text-xs text-slate-400 truncate">{away.playerName}</p>
          </div>
          <button
            type="button"
            onClick={() =>
              away.clubPhotoUrl && openZoom(away.clubPhotoUrl, `${away.clubName} Crest`)
            }
            className={`shrink-0 ${away.clubPhotoUrl ? 'cursor-pointer' : 'cursor-default'}`}
          >
            <ClubCrest team={away} size={compact ? 'sm' : 'md'} />
          </button>
        </div>
      </div>

      {compact && (
        <div className="mt-3 pt-2.5 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-slate-400 font-mono-tabular">
          <span>{match.matchDate}</span>
          <span>{match.matchTime} Asia/Dhaka</span>
        </div>
      )}
    </article>
  );
}
