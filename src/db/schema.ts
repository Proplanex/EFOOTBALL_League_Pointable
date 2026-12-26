import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  role: text('role').notNull().default('player'), // 'admin' | 'player'
  createdAt: timestamp('created_at').defaultNow(),
});

export const teams = pgTable('teams', {
  teamId: text('team_id').primaryKey(),
  clubName: text('club_name').notNull(),
  playerName: text('player_name').notNull(),
  efootballUserId: text('efootball_user_id').notNull().default(''),
  clubInitials: text('club_initials').notNull().default('FC'),
  clubColor: text('club_color').notNull().default('#00F0FF'),
  clubAccent: text('club_accent').notNull().default('#F5B700'),
  clubPhotoUrl: text('club_photo_url').notNull().default(''),
  playerPhotoUrl: text('player_photo_url').notNull().default(''),
  status: text('status').notNull().default('ACTIVE'), // 'ACTIVE' | 'INACTIVE'
  ownerUserId: text('owner_user_id'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const matches = pgTable('matches', {
  matchId: text('match_id').primaryKey(),
  stage: text('stage').notNull().default('LEAGUE'), // 'LEAGUE' | 'SEMI_FINAL' | 'FINAL'
  roundNumber: integer('round_number').notNull().default(1),
  matchDate: text('match_date').notNull(), // YYYY-MM-DD (Asia/Dhaka)
  matchTime: text('match_time').notNull().default('21:00'), // HH:mm (Asia/Dhaka)
  homeTeamId: text('home_team_id')
    .notNull()
    .references(() => teams.teamId, { onDelete: 'cascade' }),
  awayTeamId: text('away_team_id')
    .notNull()
    .references(() => teams.teamId, { onDelete: 'cascade' }),
  homeScore: integer('home_score'),
  awayScore: integer('away_score'),
  matchStatus: text('match_status').notNull().default('Upcoming'), // 'Upcoming' | 'Live' | 'Completed'
  isLocked: boolean('is_locked').notNull().default(false),
  submittedBy: text('submitted_by'),
  submissionDate: text('submission_date'),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const settings = pgTable('settings', {
  id: integer('id').primaryKey(),
  tournamentName: text('tournament_name').notNull(),
  seasonLabel: text('season_label').notNull(),
  tournamentFormat: text('tournament_format').notNull().default('DOUBLE_ROUND_ROBIN'),
  championMode: text('champion_mode').notNull().default('KNOCKOUT'), // 'LEAGUE_ONLY' | 'KNOCKOUT'
  tournamentStatus: text('tournament_status').notNull().default('ACTIVE'), // 'REGISTRATION' | 'ACTIVE' | 'COMPLETED'
  finalMatchId: text('final_match_id'),
  registrationOpensAt: text('registration_opens_at').notNull(),
  giftNote: text('gift_note').notNull(),
  adminName: text('admin_name').notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const rules = pgTable('rules', {
  id: serial('id').primaryKey(),
  displayOrder: integer('display_order').notNull(),
  category: text('category').notNull().default('General'),
  title: text('title').notNull(),
  body: text('body').notNull(),
  status: text('status').notNull().default('ACTIVE'),
});

export const hallOfFame = pgTable('hall_of_fame', {
  id: serial('id').primaryKey(),
  seasonLabel: text('season_label').notNull(),
  clubName: text('club_name').notNull(),
  playerName: text('player_name').notNull(),
  runnerUpClub: text('runner_up_club').notNull().default(''),
  runnerUpPlayer: text('runner_up_player').notNull().default(''),
  photoUrl: text('photo_url').notNull().default(''),
  scoreline: text('scoreline').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});
