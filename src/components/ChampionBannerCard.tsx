import { Crown, Trophy, X } from 'lucide-react';
import { ClubCrest } from './ClubCrest';
import { SmartFaceImage } from './SmartFaceImage';
import { usePhotoZoom } from './PhotoZoom';
import type { Team } from '../types/tournament';

export const CHAMPION_BANNER_ART = '/assets/aistudio/image_ea16d961.png';

interface ChampionBannerCardProps {
  clubName: string;
  playerName: string;
  playerPhotoUrl: string;
  clubPhotoUrl: string;
  team?: Team | null;
  scoreText?: string;
  seasonLabel?: string;
  bannerLabel?: string;
  runnerUp?: {
    clubName: string;
    playerName: string;
    playerPhotoUrl: string;
    clubPhotoUrl: string;
  } | null;
  onClose?: () => void;
}

export function ChampionBannerCard({
  clubName,
  playerName,
  playerPhotoUrl,
  clubPhotoUrl,
  team,
  scoreText,
  seasonLabel,
  bannerLabel,
  runnerUp,
  onClose,
}: ChampionBannerCardProps) {
  const { openZoom } = usePhotoZoom();

  return (
    <section
      aria-label={bannerLabel || 'Tournament Champion Banner'}
      className="overflow-hidden rounded-2xl border-2 border-[#F5B700]/75 bg-[#050811] shadow-[0_0_48px_-10px_rgba(245,183,0,0.45)]"
    >
      {/* Exact 16:9 Artwork Stage (1344x756) with Pixel-Locked Portrait & Plaque Overlays */}
      <div className="relative w-full aspect-video bg-[#050811] select-none overflow-hidden">
        <img
          src={CHAMPION_BANNER_ART}
          alt="eFootball Hub Champion Banner"
          className="absolute inset-0 h-full w-full object-cover"
        />

        {/* Subtle Season / Status Tag in Top-Left Corner */}
        {seasonLabel && (
          <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-20 rounded-md bg-black/65 border border-[#F5B700]/50 px-2.5 py-1 text-[10px] sm:text-xs font-mono-tabular font-bold uppercase tracking-wider text-[#F5B700] backdrop-blur-sm">
            {seasonLabel}
          </div>
        )}

        {/* Optional Close Button when displayed inside the Champion Celebration Popup */}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close champion popup"
            className="absolute top-3 right-3 sm:top-4 sm:right-4 z-30 h-9 w-9 rounded-full border border-white/25 bg-black/65 text-white backdrop-blur-sm flex items-center justify-center hover:bg-black/85 hover:border-[#F5B700]/70 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}

        {/* Center Gold Wreath Circular Portrait Slot (exact: cx=50%, cy=50.53%, h=39.7% -> aspect-square) */}
        <div className="absolute left-1/2 top-[50.53%] -translate-x-1/2 -translate-y-1/2 h-[40.4%] aspect-square z-10">
          {playerPhotoUrl ? (
            <button
              type="button"
              onClick={() =>
                openZoom(playerPhotoUrl, `Champion · ${playerName} (${clubName})`)
              }
              title={`View ${playerName || clubName}`}
              className="group relative h-full w-full rounded-full overflow-hidden bg-[#050811] ring-2 ring-[#F5B700]/60 shadow-[inset_0_0_24px_rgba(0,0,0,0.65)] cursor-pointer"
            >
              <SmartFaceImage
                src={playerPhotoUrl}
                alt={playerName || clubName}
                referrerPolicy="no-referrer"
                targetY={0.42}
                maxZoom={1}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
              />
            </button>
          ) : team ? (
            <div className="h-full w-full rounded-full bg-[#050811] flex items-center justify-center scale-125 sm:scale-150">
              <ClubCrest team={team} size="lg" />
            </div>
          ) : (
            <div className="h-full w-full rounded-full bg-[#050811] flex items-center justify-center">
              <Crown className="h-12 w-12 sm:h-16 sm:w-16 text-[#F5B700]" aria-hidden="true" />
            </div>
          )}

          {/* Club Crest Badge tucked on lower-right edge of the wreath */}
          {clubPhotoUrl && playerPhotoUrl && (
            <button
              type="button"
              onClick={() => openZoom(clubPhotoUrl, `${clubName} Crest`)}
              title={`${clubName} crest`}
              className="absolute bottom-[4%] right-[4%] z-20 h-[24%] w-[24%] rounded-full overflow-hidden border-2 border-[#F5B700] bg-[#050811] shadow-[0_4px_14px_rgba(0,0,0,0.85)] cursor-pointer hover:scale-105 transition-transform"
            >
              <img
                src={clubPhotoUrl}
                alt={`${clubName} crest`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </button>
          )}
        </div>

        {/* Bottom Pedestal Nameplate Plaque (exact: cx=50%, cy=86.38%, w=30.6%, h=8.6%) */}
        <div className="absolute left-1/2 top-[86.38%] -translate-x-1/2 -translate-y-1/2 w-[31%] h-[8.6%] z-20 flex flex-col items-center justify-center px-2 text-center">
          <p className="font-display font-black uppercase tracking-tight text-white leading-none truncate w-full text-[clamp(9px,1.7vw,22px)] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            {clubName}
          </p>
          {playerName && (
            <p className="font-semibold text-[#FDE047] leading-none truncate w-full text-[clamp(6px,0.95vw,13px)] mt-[2px] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
              {playerName}
            </p>
          )}
        </div>
      </div>

      {/* Clean Result & Runner-Up Footer Strip */}
      {(scoreText || runnerUp?.clubName || bannerLabel) && (
        <div className="bg-gradient-to-r from-[#1A1303] via-[#0B1120] to-[#081523] border-t border-[#F5B700]/30 px-4 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Trophy className="h-4 w-4 text-[#F5B700] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F5B700]">
                {bannerLabel || 'Official Tournament Champion'}
              </p>
              {scoreText && (
                <p className="font-mono-tabular text-xs sm:text-sm font-bold text-white truncate">
                  {scoreText}
                </p>
              )}
            </div>
          </div>

          {runnerUp?.clubName && (
            <div className="flex items-center gap-2.5 min-w-0">
              {runnerUp.playerPhotoUrl ? (
                <button
                  type="button"
                  onClick={() =>
                    openZoom(
                      runnerUp.playerPhotoUrl,
                      `Runner-Up · ${runnerUp.playerName} (${runnerUp.clubName})`,
                    )
                  }
                  className="h-9 w-9 rounded-full overflow-hidden border border-[#00F0FF]/60 bg-[#050811] shrink-0 cursor-pointer"
                >
                  <SmartFaceImage
                    src={runnerUp.playerPhotoUrl}
                    alt={runnerUp.playerName}
                    referrerPolicy="no-referrer"
                    targetY={0.45}
                    maxZoom={1}
                    className="h-full w-full object-cover"
                  />
                </button>
              ) : null}
              <div className="min-w-0 text-right">
                <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#00F0FF]">
                  Runner-Up
                </p>
                <p className="text-xs sm:text-sm font-semibold text-white truncate">
                  {runnerUp.clubName}
                  {runnerUp.playerName ? (
                    <span className="font-normal text-slate-300"> · {runnerUp.playerName}</span>
                  ) : null}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
