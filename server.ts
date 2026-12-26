import express, { type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  adminAddHallOfFame,
  adminCreateOrUpdateMatch,
  adminDeleteMatch,
  adminGenerateFixtures,
  adminGenerateGrandFinal,
  adminGenerateSemiFinals,
  adminUpdateSettings,
  getOrCreateUser,
  getTournamentSnapshot,
  getUserByUid,
  linkOrUpdateTeamForUser,
  submitPlayerScoreTransactional,
} from './src/db/tournament.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '2mb' }));

// Lightweight SSE Realtime Hub (mirrors Supabase Realtime subscriptions for matches & teams)
const sseClients = new Set<Response>();

function broadcastEvent(event: 'matches_updated' | 'teams_updated' | 'settings_updated') {
  const payload = `event: ${event}\ndata: ${JSON.stringify({ at: Date.now() })}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  sseClients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
});

// Public Tournament Snapshot
app.get('/api/tournament', async (_req, res) => {
  try {
    const snapshot = await getTournamentSnapshot();
    res.json(snapshot);
  } catch (error) {
    console.error('Failed to load tournament snapshot:', error);
    res.status(500).json({ error: 'Unable to load tournament data. Please retry.' });
  }
});

// Auth Profile Sync
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const name = typeof req.user!.name === 'string' ? req.user!.name : '';
    const user = await getOrCreateUser(uid, email, name);
    const snap = await getTournamentSnapshot();
    const linkedTeam = snap.teams.find((t) => t.ownerUserId === uid) ?? null;
    res.json({
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || name || email.split('@')[0],
      role: user.role,
      linkedTeamId: linkedTeam?.teamId ?? null,
    });
  } catch (error) {
    console.error('Failed to sync user profile:', error);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

// Helper to verify admin role from DB
async function requireAdmin(req: AuthRequest, res: Response): Promise<boolean> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return false;
  }
  const user = await getOrCreateUser(
    req.user.uid,
    req.user.email ?? '',
    typeof req.user.name === 'string' ? req.user.name : '',
  );
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required.' });
    return false;
  }
  return true;
}

const linkTeamSchema = z.object({
  mode: z.enum(['claim', 'create']),
  teamId: z.string().min(1).max(32).optional(),
  clubName: z.string().trim().min(2).max(60).optional(),
  playerName: z.string().trim().min(2).max(60).optional(),
  efootballUserId: z.string().trim().max(40).optional(),
  clubColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  clubPhotoUrl: z.string().trim().max(300).optional(),
  playerPhotoUrl: z.string().trim().max(300).optional(),
});

app.post('/api/my-team/link', requireAuth, async (req: AuthRequest, res) => {
  const parsed = linkTeamSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide valid team details.' });
    return;
  }
  try {
    const team = await linkOrUpdateTeamForUser(req.user!.uid, parsed.data);
    broadcastEvent('teams_updated');
    res.json({ team });
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'TEAM_ALREADY_CLAIMED') {
      res.status(409).json({ error: 'This club is already linked to another manager.' });
      return;
    }
    if (code === 'TEAM_NOT_FOUND') {
      res.status(404).json({ error: 'Selected club was not found.' });
      return;
    }
    res.status(500).json({ error: 'Failed to link team.' });
  }
});

const scoreSchema = z.object({
  homeScore: z.number().int().min(0).max(99),
  awayScore: z.number().int().min(0).max(99),
});

// Player (or Admin) score submission with permanent lock
app.post('/api/matches/:matchId/score', requireAuth, async (req: AuthRequest, res) => {
  const parsed = scoreSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Scores must be whole numbers between 0 and 99.' });
    return;
  }
  try {
    const dbUser = await getUserByUid(req.user!.uid);
    const isAdmin = dbUser?.role === 'admin';
    const updated = await submitPlayerScoreTransactional(
      req.user!.uid,
      isAdmin,
      String(req.params.matchId),
      parsed.data.homeScore,
      parsed.data.awayScore,
    );
    broadcastEvent('matches_updated');
    res.json({ match: updated });
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'MATCH_NOT_FOUND') {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    if (code === 'NOT_PARTICIPANT') {
      res.status(403).json({ error: 'Only participating managers can submit this score.' });
      return;
    }
    if (code === 'MATCH_LOCKED') {
      res.status(409).json({ error: 'This match score is permanently locked.' });
      return;
    }
    if (code === 'MATCH_NOT_LIVE') {
      res.status(400).json({ error: 'Score submission is only open while the match is Live.' });
      return;
    }
    res.status(500).json({ error: 'Failed to submit score.' });
  }
});

// Admin Match CRUD & Result Override
const adminMatchSchema = z
  .object({
    matchId: z.string().trim().max(32).optional(),
    stage: z.enum(['LEAGUE', 'SEMI_FINAL', 'FINAL']),
    roundNumber: z.number().int().min(1).max(200),
    matchDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    matchTime: z.string().regex(/^\d{2}:\d{2}$/),
    homeTeamId: z.string().min(1),
    awayTeamId: z.string().min(1),
    homeScore: z.number().int().min(0).max(99).nullable(),
    awayScore: z.number().int().min(0).max(99).nullable(),
    matchStatus: z.enum(['Upcoming', 'Live', 'Completed']),
    isLocked: z.boolean().optional(),
  })
  .refine((d) => d.homeTeamId !== d.awayTeamId, {
    message: 'Home and Away teams must be different.',
  });

app.post('/api/admin/matches', requireAuth, async (req: AuthRequest, res) => {
  if (!(await requireAdmin(req, res))) return;
  const parsed = adminMatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid match payload.' });
    return;
  }
  try {
    const match = await adminCreateOrUpdateMatch(req.user!.uid, parsed.data);
    broadcastEvent('matches_updated');
    res.json({ match });
  } catch {
    res.status(500).json({ error: 'Failed to save fixture.' });
  }
});

app.delete('/api/admin/matches/:matchId', requireAuth, async (req: AuthRequest, res) => {
  if (!(await requireAdmin(req, res))) return;
  try {
    await adminDeleteMatch(String(req.params.matchId));
    broadcastEvent('matches_updated');
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete fixture.' });
  }
});

const generateSchema = z.object({
  legs: z.number().int().min(1).max(3),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  matchesPerDay: z.number().int().min(1).max(8).default(4),
  replaceLeague: z.boolean().default(true),
});

app.post('/api/admin/generate-fixtures', requireAuth, async (req: AuthRequest, res) => {
  if (!(await requireAdmin(req, res))) return;
  const parsed = generateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please check generator dates and leg count (1x–3x).' });
    return;
  }
  try {
    const result = await adminGenerateFixtures(
      req.user!.uid,
      parsed.data.legs,
      parsed.data.startDate,
      parsed.data.endDate,
      parsed.data.matchesPerDay,
      parsed.data.replaceLeague,
    );
    broadcastEvent('matches_updated');
    res.json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'INVALID_DATE_RANGE') {
      res.status(400).json({ error: 'End date must be on or after the start date.' });
      return;
    }
    if (msg === 'NOT_ENOUGH_TEAMS') {
      res.status(400).json({ error: 'At least 2 active teams are required to generate fixtures.' });
      return;
    }
    if (msg.startsWith('DATE_RANGE_TOO_SHORT:')) {
      const needed = msg.split(':')[1];
      res.status(400).json({
        error: `Date range is too short for the selected matches/day. Extend end date to at least ${needed}.`,
      });
      return;
    }
    res.status(500).json({ error: 'Failed to generate fixtures.' });
  }
});

const dateOnlySchema = z.object({
  matchDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

app.post('/api/admin/generate-semis', requireAuth, async (req: AuthRequest, res) => {
  if (!(await requireAdmin(req, res))) return;
  const parsed = dateOnlySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid YYYY-MM-DD date required.' });
    return;
  }
  try {
    const result = await adminGenerateSemiFinals(req.user!.uid, parsed.data.matchDate);
    broadcastEvent('matches_updated');
    res.json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'NOT_ENOUGH_TEAMS') {
      res.status(400).json({ error: 'At least 4 teams are required for semi-finals.' });
      return;
    }
    res.status(500).json({ error: 'Failed to generate semi-finals.' });
  }
});

app.post('/api/admin/generate-final', requireAuth, async (req: AuthRequest, res) => {
  if (!(await requireAdmin(req, res))) return;
  const parsed = dateOnlySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid YYYY-MM-DD date required.' });
    return;
  }
  try {
    const result = await adminGenerateGrandFinal(req.user!.uid, parsed.data.matchDate);
    broadcastEvent('matches_updated');
    res.json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'SEMI_FINALS_INCOMPLETE') {
      res.status(400).json({ error: 'Both SF-1 and SF-2 must be Completed before generating the Final.' });
      return;
    }
    if (msg === 'SEMI_FINALS_TIED') {
      res.status(400).json({ error: 'Semi-final matches cannot be tied. Update final scorelines first.' });
      return;
    }
    res.status(500).json({ error: 'Failed to generate Grand Final.' });
  }
});

const settingsSchema = z.object({
  championMode: z.enum(['LEAGUE_ONLY', 'KNOCKOUT']).optional(),
  tournamentStatus: z.enum(['REGISTRATION', 'ACTIVE', 'COMPLETED']).optional(),
  giftNote: z.string().trim().max(400).optional(),
  registrationOpensAt: z.string().trim().max(64).optional(),
});

app.patch('/api/admin/settings', requireAuth, async (req: AuthRequest, res) => {
  if (!(await requireAdmin(req, res))) return;
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings update.' });
    return;
  }
  try {
    const updated = await adminUpdateSettings(parsed.data);
    broadcastEvent('settings_updated');
    res.json({ settings: updated });
  } catch {
    res.status(500).json({ error: 'Failed to update tournament settings.' });
  }
});

const hofSchema = z.object({
  seasonLabel: z.string().trim().min(2).max(60),
  clubName: z.string().trim().min(2).max(80),
  playerName: z.string().trim().min(2).max(80),
  runnerUpClub: z.string().trim().max(80).optional(),
  runnerUpPlayer: z.string().trim().max(80).optional(),
  photoUrl: z.string().trim().max(300).optional(),
  scoreline: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(400).optional(),
});

app.post('/api/admin/hall-of-fame', requireAuth, async (req: AuthRequest, res) => {
  if (!(await requireAdmin(req, res))) return;
  const parsed = hofSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter season, club, and player details.' });
    return;
  }
  try {
    const entry = await adminAddHallOfFame(parsed.data);
    broadcastEvent('settings_updated');
    res.json({ entry });
  } catch {
    res.status(500).json({ error: 'Failed to add Hall of Fame entry.' });
  }
});

async function start() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    process.env['DISABLE_HMR'] = 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    // Provide a lightweight no-WebSocket /@vite/client module so Vite 8 never attempts
    // to connect an HMR WebSocket behind AI Studio's reverse proxy.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`);
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`PitchPulse OS server listening on http://0.0.0.0:${port}`);
  });
}

start();
