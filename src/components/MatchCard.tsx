import { Lock } from 'lucide-react';
import { ClubCrest } from './ClubCrest';
import { SmartFaceImage } from './SmartFaceImage';
import { usePhotoZoom } from './PhotoZoom';
import { formatDhakaDateLabel } from '../lib/dhakaTime';
import { getMatchStageLabel } from '../lib/tournamentMath';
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
  const isKnockout = match.stage !== 'LEAGUE' && match.stage !== 'GROUP';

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
            {getMatchStageLabel(match.stage, match.groupName, match.roundNumber)}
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
          <div className="relative shrink-0">
            {home.playerPhotoUrl ? (
              <button
                type="button"
                onClick={() =>
                  openZoom(home.playerPhotoUrl, `${home.playerName} (${home.clubName})`)
                }
                className={`block overflow-hidden border border-[#00F0FF]/45 bg-[#050811] cursor-pointer ${
                  compact ? 'h-9 w-9 rounded-lg' : 'h-11 w-11 rounded-xl'
                }`}
                title={`View ${home.playerName}`}
              >
                <SmartFaceImage
                  src={home.playerPhotoUrl}
                  alt={home.playerName}
                  referrerPolicy="no-referrer"
                  targetY={0.45}
                  maxZoom={1}
                  className="h-full w-full object-cover"
                />
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  home.clubPhotoUrl && openZoom(home.clubPhotoUrl, `${home.clubName} Crest`)
                }
                className={`block ${home.clubPhotoUrl ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <ClubCrest team={home} size={compact ? 'sm' : 'md'} />
              </button>
            )}
            {home.playerPhotoUrl && home.clubPhotoUrl && (
              <img
                src={home.clubPhotoUrl}
                alt={`${home.clubName} logo`}
                referrerPolicy="no-referrer"
                className="absolute -bottom-1 -right-1 h-4 w-4 rounded object-cover border border-[#050811] bg-[#050811] pointer-events-none"
              />
            )}
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-slate-100 text-sm truncate">{home.clubName}</p>
            <p className="text-xs text-slate-300 truncate">{home.playerName}</p>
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
            <p className="text-xs text-slate-300 truncate">{away.playerName}</p>
          </div>
          <div className="relative shrink-0">
            {away.playerPhotoUrl ? (
              <button
                type="button"
                onClick={() =>
                  openZoom(away.playerPhotoUrl, `${away.playerName} (${away.clubName})`)
                }
                className={`block overflow-hidden border border-[#00F0FF]/45 bg-[#050811] cursor-pointer ${
                  compact ? 'h-9 w-9 rounded-lg' : 'h-11 w-11 rounded-xl'
                }`}
                title={`View ${away.playerName}`}
              >
                <SmartFaceImage
                  src={away.playerPhotoUrl}
                  alt={away.playerName}
                  referrerPolicy="no-referrer"
                  targetY={0.45}
                  maxZoom={1}
                  className="h-full w-full object-cover"
                />
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  away.clubPhotoUrl && openZoom(away.clubPhotoUrl, `${away.clubName} Crest`)
                }
                className={`block ${away.clubPhotoUrl ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <ClubCrest team={away} size={compact ? 'sm' : 'md'} />
              </button>
            )}
            {away.playerPhotoUrl && away.clubPhotoUrl && (
              <img
                src={away.clubPhotoUrl}
                alt={`${away.clubName} logo`}
                referrerPolicy="no-referrer"
                className="absolute -bottom-1 -left-1 h-4 w-4 rounded object-cover border border-[#050811] bg-[#050811] pointer-events-none"
              />
            )}
          </div>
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
