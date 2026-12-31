import { Crown, Trophy } from 'lucide-react';
import { ClubCrest } from './ClubCrest';
import { SmartFaceImage } from './SmartFaceImage';
import { usePhotoZoom } from './PhotoZoom';
import { formatDhakaDateLabel } from '../lib/dhakaTime';
import type { MatchRecord, Team } from '../types/tournament';

export type ClashVariant = 'compact' | 'featured' | 'final';

interface KnockoutClashCardProps {
  label: string;
  homeTeam?: Team;
  awayTeam?: Team;
  match?: MatchRecord;
  variant?: ClashVariant;
  seasonLabel?: string;
}

export function KnockoutClashCard({
  label,
  homeTeam,
  awayTeam,
  match,
  variant = 'compact',
  seasonLabel,
}: KnockoutClashCardProps) {
  const { openZoom } = usePhotoZoom();

  const isCompleted =
    match?.matchStatus === 'Completed' &&
    match.homeScore !== null &&
    match.awayScore !== null;
  const isLive = match?.matchStatus === 'Live';
  const hasScore =
    match &&
    match.homeScore !== null &&
    match.awayScore !== null &&
    (isCompleted || isLive);

  const homeWon = Boolean(isCompleted && (match?.homeScore ?? 0) > (match?.awayScore ?? 0));
  const awayWon = Boolean(isCompleted && (match?.awayScore ?? 0) > (match?.homeScore ?? 0));

  const homeName = homeTeam?.clubName ?? 'TBD';
  const awayName = awayTeam?.clubName ?? 'TBD';

  const statusText = isLive
    ? 'LIVE NOW'
    : isCompleted
      ? 'FULL TIME'
      : match
        ? `${formatDhakaDateLabel(match.matchDate).toUpperCase()} · ${match.matchTime} BST`
        : 'MATCHUP SET';

  const renderFighterAvatar = (
    team: Team | undefined,
    side: 'home' | 'away',
    sizeClass: string,
    crestClass: string,
    ringClass: string,
  ) => {
    const won = side === 'home' ? homeWon : awayWon;
    const lost = side === 'home' ? awayWon : homeWon;
    const activeRing = won
      ? 'border-[#F5B700] shadow-[0_0_24px_rgba(245,183,0,0.7)]'
      : ringClass;

    return (
      <div className={`relative shrink-0 transition-opacity ${lost ? 'opacity-55' : ''}`}>
        {won && (
          <Crown
            aria-label="Winner"
            className={`absolute z-20 -top-3 ${
              side === 'home' ? '-left-2 -rotate-12' : '-right-2 rotate-12'
            } ${variant === 'final' ? 'h-7 w-7' : 'h-4 w-4'} text-[#F5B700] fill-[#F5B700] drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]`}
          />
        )}
        {team?.playerPhotoUrl ? (
          <button
            type="button"
            onClick={() =>
              openZoom(
                team.playerPhotoUrl,
                `${label} · ${team.playerName} (${team.clubName})`,
              )
            }
            className={`block overflow-hidden bg-[#050811] cursor-pointer hover:scale-[1.04] transition-transform ${sizeClass} ${activeRing}`}
            title={`View ${team.playerName}`}
          >
            <SmartFaceImage
              src={team.playerPhotoUrl}
              alt={team.playerName}
              referrerPolicy="no-referrer"
              targetY={0.42}
              maxZoom={1}
              className="h-full w-full object-cover"
            />
          </button>
        ) : (
          <div className={`flex items-center justify-center bg-[#050811]/85 ${sizeClass} ${activeRing}`}>
            {team ? (
              <ClubCrest team={team} size={variant === 'final' ? 'lg' : 'sm'} />
            ) : (
              <span className="font-display font-bold text-xs text-slate-400">?</span>
            )}
          </div>
        )}
        {team?.playerPhotoUrl && team.clubPhotoUrl && (
          <img
            src={team.clubPhotoUrl}
            alt={`${team.clubName} crest`}
            referrerPolicy="no-referrer"
            className={`pointer-events-none absolute z-10 object-cover border-white bg-[#050811] shadow-md ${crestClass}`}
          />
        )}
      </div>
    );
  };

  /* -------------------------------------------------------------------------- */
  /* GRAND FINAL POSTER (Shield Crest + Stadium Lights + Club Splash Backdrops) */
  /* -------------------------------------------------------------------------- */
  if (variant === 'final') {
    return (
      <div className="relative overflow-hidden rounded-2xl border-2 border-[#F5B700]/70 bg-[#050811] shadow-[0_0_50px_rgba(245,183,0,0.22),0_16px_40px_rgba(0,0,0,0.75)] min-h-[300px] sm:min-h-[330px] flex flex-col justify-between px-4 py-5 sm:px-8 sm:py-6">
        {/* Dramatic Stadium Floodlight Sky & Pitch Horizon */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.38)_0%,rgba(14,116,144,0.22)_38%,rgba(5,8,17,0.96)_78%)]"
        />
        {/* Halftone X-Pattern Accent Dots (Left & Right) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-6 left-4 h-24 w-28 opacity-20 [background-image:radial-gradient(rgba(255,255,255,0.75)_1.2px,transparent_1.2px)] [background-size:10px_10px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-6 right-4 h-24 w-28 opacity-20 [background-image:radial-gradient(rgba(255,255,255,0.75)_1.2px,transparent_1.2px)] [background-size:10px_10px]"
        />

        {/* Angled Left & Right Club Backdrop Color Waves */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-[45%] opacity-25 bg-gradient-to-br from-[#00F0FF] via-[#0284C7] to-transparent [clip-path:polygon(0_28%,72%_48%,52%_100%,0_100%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-[45%] opacity-25 bg-gradient-to-bl from-[#F5B700] via-[#EA580C] to-transparent [clip-path:polygon(100%_28%,28%_48%,48%_100%,100%_100%)]"
        />

        {/* Watermark Club Crests Behind Finalists */}
        {homeTeam?.clubPhotoUrl && (
          <img
            src={homeTeam.clubPhotoUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none hidden sm:block absolute left-3 bottom-4 h-36 w-36 object-cover opacity-20 -rotate-12 blur-[0.5px] rounded-2xl"
          />
        )}
        {awayTeam?.clubPhotoUrl && (
          <img
            src={awayTeam.clubPhotoUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none hidden sm:block absolute right-3 bottom-4 h-36 w-36 object-cover opacity-20 rotate-12 blur-[0.5px] rounded-2xl"
          />
        )}

        {/* Glowing Turf Horizon Strip */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-emerald-950/60 via-[#050811]/70 to-transparent"
        />

        {/* Top Championship Shield Crest */}
        <div className="relative z-10 flex flex-col items-center text-center">
          <div className="relative w-full max-w-md mx-auto">
            <div className="mx-auto w-[92%] sm:w-[88%] rounded-b-[44px] rounded-t-2xl border-[3px] border-white/85 bg-gradient-to-b from-[#0C4A6E]/90 via-[#082F49]/95 to-[#050811]/95 px-5 py-3 sm:px-8 sm:py-4 shadow-[0_10px_30px_rgba(0,0,0,0.65),0_0_24px_rgba(0,240,255,0.28)]">
              <p className="font-mono-tabular text-[10px] sm:text-xs font-bold uppercase tracking-[0.26em] text-[#7DD3FC]">
                eFootball Hub
              </p>
              <p className="font-display font-black uppercase text-sm sm:text-base tracking-[0.14em] text-white/90 leading-tight mt-0.5">
                {seasonLabel || 'Championship'}
              </p>
              <h3 className="font-display italic font-black uppercase text-4xl sm:text-5xl tracking-tight text-[#F5B700] leading-[0.95] drop-shadow-[0_4px_16px_rgba(245,183,0,0.5)]">
                FINAL
              </h3>
              <p className="mt-1.5 inline-flex items-center gap-1.5 font-mono-tabular text-[10px] sm:text-xs font-bold uppercase tracking-wider text-white">
                {isLive && (
                  <span className="h-2 w-2 rounded-full bg-[#00F0FF] animate-pulse" aria-hidden="true" />
                )}
                <span className={isLive ? 'text-[#00F0FF]' : isCompleted ? 'text-emerald-300' : 'text-slate-200'}>
                  {statusText}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Center Finalist Clash Arena + Pill VS Bar */}
        <div className="relative z-10 my-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-5 max-w-4xl w-full mx-auto">
          {/* Home Finalist */}
          <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5 sm:gap-4 min-w-0">
            <div className="order-2 sm:order-1 min-w-0 text-center sm:text-right">
              <p className="font-display font-black uppercase text-base sm:text-2xl text-white tracking-tight truncate drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                {homeName}
              </p>
              {homeTeam?.playerName && (
                <p className="text-[11px] sm:text-xs font-semibold text-[#7DD3FC] truncate">
                  {homeTeam.playerName}
                </p>
              )}
            </div>
            <div className="order-1 sm:order-2">
              {renderFighterAvatar(
                homeTeam,
                'home',
                'h-24 w-24 sm:h-32 sm:w-32 rounded-2xl border-[3px]',
                'h-8 w-8 sm:h-9 sm:w-9 -bottom-1.5 -right-1.5 rounded-lg border-2',
                'border-[#00F0FF] shadow-[0_0_24px_rgba(0,240,255,0.45)]',
              )}
            </div>
          </div>

          {/* Center Pill VS / Score Circle */}
          <div className="flex flex-col items-center justify-center shrink-0">
            <div
              className={`flex items-center justify-center rounded-full border-[3px] border-white shadow-[0_0_30px_rgba(245,183,0,0.55),0_8px_20px_rgba(0,0,0,0.75)] ${
                hasScore
                  ? 'h-16 px-4 sm:h-20 sm:px-6 bg-[#050811]/95'
                  : 'h-14 w-14 sm:h-[72px] sm:w-[72px] bg-gradient-to-br from-[#FDE047] via-[#F5B700] to-[#EA580C]'
              }`}
            >
              {hasScore ? (
                <div className="flex items-center gap-1.5 sm:gap-2 font-display font-black font-mono-tabular leading-none">
                  <span className={`text-2xl sm:text-4xl ${homeWon ? 'text-[#F5B700]' : 'text-[#38BDF8]'}`}>
                    {match?.homeScore}
                  </span>
                  <span className="text-white/60 text-sm sm:text-lg">-</span>
                  <span className={`text-2xl sm:text-4xl ${awayWon ? 'text-[#F5B700]' : 'text-[#FB923C]'}`}>
                    {match?.awayScore}
                  </span>
                </div>
              ) : (
                <span className="font-display italic font-black text-2xl sm:text-3xl tracking-tight text-[#050811]">
                  VS
                </span>
              )}
            </div>
          </div>

          {/* Away Finalist */}
          <div className="flex flex-col sm:flex-row items-center justify-start gap-2.5 sm:gap-4 min-w-0">
            {renderFighterAvatar(
              awayTeam,
              'away',
              'h-24 w-24 sm:h-32 sm:w-32 rounded-2xl border-[3px]',
              'h-8 w-8 sm:h-9 sm:w-9 -bottom-1.5 -right-1.5 rounded-lg border-2',
              'border-[#F5B700] shadow-[0_0_24px_rgba(245,183,0,0.45)]',
            )}
            <div className="min-w-0 text-center sm:text-left">
              <p className="font-display font-black uppercase text-base sm:text-2xl text-white tracking-tight truncate drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                {awayName}
              </p>
              {awayTeam?.playerName && (
                <p className="text-[11px] sm:text-xs font-semibold text-[#FDBA74] truncate">
                  {awayTeam.playerName}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Slogan & eFootball Hub Branding */}
        <div className="relative z-10 text-center space-y-1">
          <p className="font-display italic font-bold text-sm sm:text-lg tracking-wide text-[#F5B700] drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
            &ldquo;Legends are made under final lights.&rdquo;
          </p>
          <p className="inline-flex items-center justify-center gap-1.5 text-[10px] sm:text-[11px] font-mono-tabular uppercase tracking-[0.2em] text-slate-300">
            <Trophy className="h-3 w-3 text-[#00F0FF]" aria-hidden="true" />
            Live on eFootball Hub
          </p>
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* SEMI-FINAL FRAME (Metallic Beveled Silver Frame · Crimson Red vs Blue)     */
  /* -------------------------------------------------------------------------- */
  if (variant === 'featured') {
    return (
      <div className="relative rounded-xl p-[3px] bg-gradient-to-br from-slate-200 via-slate-500 to-slate-300 shadow-[0_0_26px_rgba(220,38,38,0.22),0_0_26px_rgba(37,99,235,0.22),0_12px_28px_rgba(0,0,0,0.65)]">
        {/* Metallic Corner Bracket Clips (Top-Left & Bottom-Right, matching reference) */}
        <div aria-hidden="true" className="pointer-events-none absolute -top-1.5 left-5 z-20 flex gap-1">
          <span className="h-4 w-2 -skew-x-[22deg] rounded-[1px] bg-gradient-to-b from-slate-100 via-slate-300 to-slate-600 shadow-md border border-white/40" />
          <span className="h-4 w-2 -skew-x-[22deg] rounded-[1px] bg-gradient-to-b from-slate-100 via-slate-300 to-slate-600 shadow-md border border-white/40" />
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-1.5 right-5 z-20 flex gap-1">
          <span className="h-4 w-2 -skew-x-[22deg] rounded-[1px] bg-gradient-to-b from-slate-100 via-slate-300 to-slate-600 shadow-md border border-white/40" />
          <span className="h-4 w-2 -skew-x-[22deg] rounded-[1px] bg-gradient-to-b from-slate-100 via-slate-300 to-slate-600 shadow-md border border-white/40" />
        </div>

        <div className="relative overflow-hidden rounded-[9px] bg-[#050811] min-h-[172px] sm:min-h-[192px] flex flex-col justify-between">
          {/* Left Deep Crimson Red Striped Panel */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#DC2626] via-[#991B1B] to-[#450A0A] [clip-path:polygon(0_0,58%_0,42%_100%,0_100%)]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-25 [background-image:repeating-linear-gradient(-32deg,transparent,transparent_14px,rgba(255,255,255,0.22)_14px,rgba(255,255,255,0.22)_26px)] [clip-path:polygon(0_0,58%_0,42%_100%,0_100%)]"
          />

          {/* Right Deep Royal Electric Blue Striped Panel */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-bl from-[#2563EB] via-[#1D4ED8] to-[#0A194E] [clip-path:polygon(58%_0,100%_0,100%_100%,42%_100%)]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-25 [background-image:repeating-linear-gradient(-32deg,transparent,transparent_14px,rgba(255,255,255,0.22)_14px,rgba(255,255,255,0.22)_26px)] [clip-path:polygon(58%_0,100%_0,100%_100%,42%_100%)]"
          />

          {/* Metallic Silver Slanted Center Divider */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-slate-100 via-slate-300 to-slate-500 shadow-[0_0_16px_rgba(255,255,255,0.65)] [clip-path:polygon(57.2%_0,58.8%_0,42.8%_100%,41.2%_100%)]"
          />

          {/* Subtle Inner Edge Darkening for Crisp Text */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/35"
          />

          {/* Top Tag Strip */}
          <div className="relative z-10 flex items-center justify-between px-3.5 pt-2.5 text-[10px] sm:text-[11px] font-mono-tabular font-bold uppercase tracking-wider">
            <span className="rounded bg-black/65 border border-white/25 px-2 py-0.5 text-white">
              {label}
            </span>
            {isLive ? (
              <span className="inline-flex items-center gap-1 rounded bg-black/75 border border-[#00F0FF] px-2 py-0.5 text-[#00F0FF]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00F0FF] animate-pulse" />
                LIVE
              </span>
            ) : isCompleted ? (
              <span className="rounded bg-black/65 border border-emerald-400/50 px-2 py-0.5 text-emerald-300">
                FINAL
              </span>
            ) : match ? (
              <span className="rounded bg-black/60 border border-white/20 px-2 py-0.5 text-slate-100">
                {formatDhakaDateLabel(match.matchDate).split(',')[0]} · {match.matchTime}
              </span>
            ) : (
              <span className="rounded bg-black/60 border border-[#F5B700]/45 px-2 py-0.5 text-[#F5B700]">
                READY
              </span>
            )}
          </div>

          {/* Main Semi-Final Arena */}
          <div className="relative z-10 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4 px-3.5 sm:px-5 py-4">
            {/* Home (Crimson Red Side) */}
            <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 min-w-0">
              {renderFighterAvatar(
                homeTeam,
                'home',
                'h-20 w-20 sm:h-24 sm:w-24 rounded-xl border-2',
                'h-6 w-6 sm:h-7 sm:w-7 -bottom-1.5 -right-1.5 rounded-md border',
                'border-slate-200 shadow-[0_6px_18px_rgba(0,0,0,0.6)]',
              )}
              <div className="min-w-0 text-center sm:text-left">
                <p className="font-display font-black uppercase text-sm sm:text-lg text-white leading-tight truncate [text-shadow:0_2px_8px_rgba(0,0,0,0.85)]">
                  {homeName}
                </p>
                {homeTeam?.playerName && (
                  <p className="text-[11px] font-semibold text-red-100/90 truncate [text-shadow:0_1px_4px_rgba(0,0,0,0.9)]">
                    {homeTeam.playerName}
                  </p>
                )}
              </div>
            </div>

            {/* Center Crisp Silver VS / Score */}
            <div className="flex flex-col items-center justify-center shrink-0 select-none">
              {hasScore ? (
                <div className="flex items-center gap-1.5 -skew-x-12 rounded-lg bg-[#050811]/90 border-2 border-slate-200 px-3 py-1 shadow-[4px_4px_0_rgba(0,0,0,0.75)]">
                  <span className={`font-display font-black font-mono-tabular text-2xl sm:text-3xl leading-none ${homeWon ? 'text-[#F5B700]' : 'text-red-300'}`}>
                    {match?.homeScore}
                  </span>
                  <span className="font-display font-black text-white/60 text-sm">-</span>
                  <span className={`font-display font-black font-mono-tabular text-2xl sm:text-3xl leading-none ${awayWon ? 'text-[#F5B700]' : 'text-blue-300'}`}>
                    {match?.awayScore}
                  </span>
                </div>
              ) : (
                <span className="font-display italic font-black text-4xl sm:text-5xl leading-none tracking-tight text-slate-100 drop-shadow-[0_4px_12px_rgba(0,0,0,0.95)] [text-shadow:2px_2px_0_#000,_-1px_-1px_0_rgba(255,255,255,0.45)]">
                  VS
                </span>
              )}
            </div>

            {/* Away (Royal Blue Side) */}
            <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2 sm:gap-3 min-w-0">
              <div className="min-w-0 text-center sm:text-right">
                <p className="font-display font-black uppercase text-sm sm:text-lg text-white leading-tight truncate [text-shadow:0_2px_8px_rgba(0,0,0,0.85)]">
                  {awayName}
                </p>
                {awayTeam?.playerName && (
                  <p className="text-[11px] font-semibold text-blue-100/90 truncate [text-shadow:0_1px_4px_rgba(0,0,0,0.9)]">
                    {awayTeam.playerName}
                  </p>
                )}
              </div>
              {renderFighterAvatar(
                awayTeam,
                'away',
                'h-20 w-20 sm:h-24 sm:w-24 rounded-xl border-2',
                'h-6 w-6 sm:h-7 sm:w-7 -bottom-1.5 -right-1.5 rounded-md border',
                'border-slate-200 shadow-[0_6px_18px_rgba(0,0,0,0.6)]',
              )}
            </div>
          </div>

          <div className="h-1" aria-hidden="true" />
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* QUARTER-FINAL CLASH (Aggressive Blue vs Orange/Red Comic VS Style)         */
  /* -------------------------------------------------------------------------- */
  return (
    <div
      className={`group relative overflow-hidden rounded-xl border ${
        isLive
          ? 'border-[#00F0FF]/80 shadow-[0_0_24px_rgba(0,240,255,0.25),0_8px_24px_rgba(0,0,0,0.5)]'
          : 'border-white/25 shadow-[0_10px_28px_rgba(0,0,0,0.55)]'
      } bg-[#050811] min-h-[118px] sm:min-h-[130px]`}
    >
      {/* Left Electric Blue Side */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-[#0284C7] via-[#0369A1] to-[#083344] [clip-path:polygon(0_0,56%_0,46%_100%,0_100%)]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-20 [background-image:repeating-linear-gradient(-22deg,transparent,transparent_12px,rgba(255,255,255,0.35)_12px,rgba(255,255,255,0.35)_15px)] [clip-path:polygon(0_0,56%_0,46%_100%,0_100%)]"
      />

      {/* Right Fiery Orange-Red Side */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-bl from-[#DC2626] via-[#EA580C] to-[#7C2D12] [clip-path:polygon(56%_0,100%_0,100%_100%,46%_100%)]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-20 [background-image:repeating-linear-gradient(22deg,transparent,transparent_12px,rgba(255,255,255,0.32)_12px,rgba(255,255,255,0.32)_15px)] [clip-path:polygon(56%_0,100%_0,100%_100%,46%_100%)]"
      />

      {/* Razor-Sharp Diagonal White Slash Divider */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-white shadow-[0_0_14px_rgba(255,255,255,0.9)] [clip-path:polygon(55.4%_0,56.6%_0,46.6%_100%,45.4%_100%)]"
      />

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/35"
      />

      {/* Top Match Tag Strip */}
      <div className="relative z-10 flex items-center justify-between px-3 pt-2 text-[10px] sm:text-[11px] font-mono-tabular font-bold uppercase tracking-wider">
        <span className="inline-flex items-center gap-1.5 rounded bg-black/65 border border-white/20 px-2 py-0.5 text-[#F5B700]">
          {label}
        </span>
        {isLive ? (
          <span className="inline-flex items-center gap-1 rounded bg-[#050811]/85 border border-[#00F0FF] px-2 py-0.5 text-[#00F0FF]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#00F0FF] animate-pulse" />
            LIVE
          </span>
        ) : isCompleted ? (
          <span className="rounded bg-black/65 border border-emerald-400/50 px-2 py-0.5 text-emerald-300">
            FINAL
          </span>
        ) : match ? (
          <span className="rounded bg-black/60 border border-white/15 px-2 py-0.5 text-slate-200">
            {formatDhakaDateLabel(match.matchDate).split(',')[0]} · {match.matchTime}
          </span>
        ) : (
          <span className="rounded bg-black/60 border border-[#F5B700]/40 px-2 py-0.5 text-[#F5B700]">
            MATCHUP SET
          </span>
        )}
      </div>

      {/* Main Clash Arena */}
      <div className="relative z-10 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4 px-3 sm:px-5 py-2.5 sm:py-3">
        {/* HOME (BLUE CORNER) */}
        <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 min-w-0">
          {renderFighterAvatar(
            homeTeam,
            'home',
            'h-14 w-14 sm:h-16 sm:w-16 rounded-xl border-2',
            'h-5 w-5 sm:h-6 sm:w-6 -bottom-1 -right-1 rounded border',
            'border-[#7DD3FC] shadow-[0_6px_18px_rgba(0,0,0,0.55)]',
          )}
          <div className="min-w-0 flex flex-col items-center sm:items-start">
            <div className="max-w-full -skew-x-12 bg-white text-[#050811] font-display font-black uppercase tracking-tight shadow-[3px_3px_0_rgba(0,0,0,0.75)] text-[11px] sm:text-xs px-2 py-0.5">
              <span className="block skew-x-12 truncate">{homeName}</span>
            </div>
            {homeTeam?.playerName && (
              <span
                className={`mt-1 text-[10px] sm:text-xs font-semibold truncate max-w-full [text-shadow:0_1px_4px_rgba(0,0,0,0.9)] ${
                  homeWon ? 'text-[#FDE047]' : 'text-white/95'
                }`}
              >
                {homeTeam.playerName}
              </span>
            )}
          </div>
        </div>

        {/* CENTER AGGRESSIVE VS / LIVE SCORE */}
        <div className="flex flex-col items-center justify-center shrink-0 select-none">
          {hasScore ? (
            <div className="flex items-center gap-1.5 -skew-x-12 rounded-lg bg-[#050811]/90 border-2 border-white px-2.5 sm:px-3 py-1 shadow-[4px_4px_0_rgba(0,0,0,0.8)]">
              <span className={`font-display font-black font-mono-tabular leading-none text-xl sm:text-2xl ${homeWon ? 'text-[#F5B700]' : 'text-[#38BDF8]'}`}>
                {match?.homeScore}
              </span>
              <span className="font-display font-black text-white/60 text-sm">-</span>
              <span className={`font-display font-black font-mono-tabular leading-none text-xl sm:text-2xl ${awayWon ? 'text-[#F5B700]' : 'text-[#FB923C]'}`}>
                {match?.awayScore}
              </span>
            </div>
          ) : (
            <div className="font-display italic font-black tracking-tighter leading-none -skew-x-12 flex items-center text-2xl sm:text-3xl [text-shadow:3px_3px_0_#000,_-1px_-1px_0_#000,_1px_-1px_0_#000,_-1px_1px_0_#000,_0_0_20px_rgba(255,255,255,0.45)]">
              <span className="text-[#EF4444]">V</span>
              <span className="text-[#38BDF8] -ml-1">S</span>
            </div>
          )}
        </div>

        {/* AWAY (ORANGE/RED CORNER) */}
        <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2 sm:gap-3 min-w-0">
          <div className="min-w-0 flex flex-col items-center sm:items-end">
            <div className="max-w-full -skew-x-12 bg-white text-[#050811] font-display font-black uppercase tracking-tight shadow-[3px_3px_0_rgba(0,0,0,0.75)] text-[11px] sm:text-xs px-2 py-0.5">
              <span className="block skew-x-12 truncate">{awayName}</span>
            </div>
            {awayTeam?.playerName && (
              <span
                className={`mt-1 text-[10px] sm:text-xs font-semibold truncate max-w-full [text-shadow:0_1px_4px_rgba(0,0,0,0.9)] ${
                  awayWon ? 'text-[#FDE047]' : 'text-white/95'
                }`}
              >
                {awayTeam.playerName}
              </span>
            )}
          </div>
          {renderFighterAvatar(
            awayTeam,
            'away',
            'h-14 w-14 sm:h-16 sm:w-16 rounded-xl border-2',
            'h-5 w-5 sm:h-6 sm:w-6 -bottom-1 -right-1 rounded border',
            'border-[#FDBA74] shadow-[0_6px_18px_rgba(0,0,0,0.55)]',
          )}
        </div>
      </div>
    </div>
  );
}
