-- PitchPulse OS — Efootball Super League Season 2
-- Migration 003: Idempotent Seed Data (Settings, 8 Clubs, Bangla Rules, Hall of Fame & Sample Fixtures)
-- Safe to run once in Supabase SQL Editor right after 001_init_pitchpulse.sql.

INSERT INTO public.settings (
  id, tournament_name, season_label, tournament_format, tournament_status,
  final_match_id, registration_opens_at, gift_note, admin_name
)
VALUES (
  1,
  'Efootball Super League Season 2',
  'Season 2',
  'KNOCKOUT',
  'ACTIVE',
  NULL,
  '2026-12-07T07:00:00+06:00',
  'League Champion receives an exciting championship gift presented by Tournament Admin Md. Julhash Uddin.',
  'Md. Julhash Uddin'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.teams (
  team_id, club_name, player_name, efootball_user_id, club_initials, club_color, club_accent, status
)
VALUES
  ('TM-01', 'Dhaka Dynamos FC', 'Md. Julhash Uddin', 'ASDF-982-4410', 'DD', '#00F0FF', '#F5B700', 'ACTIVE'),
  ('TM-02', 'Chattogram Mariners', 'Tanvir Ahmed', 'CHTG-412-9083', 'CM', '#38BDF8', '#F8FAFC', 'ACTIVE'),
  ('TM-03', 'Sylhet Strikers SC', 'Rakibul Hasan', 'SYLT-773-2201', 'SS', '#10B981', '#F5B700', 'ACTIVE'),
  ('TM-04', 'Rajshahi Royals', 'Mehedi Karim', 'RAJS-509-6634', 'RR', '#F5B700', '#0B1120', 'ACTIVE'),
  ('TM-05', 'Khulna Titans XI', 'Naimur Rahman', 'KHLN-318-7749', 'KT', '#F43F5E', '#F8FAFC', 'ACTIVE'),
  ('TM-06', 'Barishal Vanguard', 'Sabbir Hossain', 'BRSL-640-1152', 'BV', '#818CF8', '#00F0FF', 'ACTIVE'),
  ('TM-07', 'Rangpur Wolves', 'Ariful Islam', 'RNGP-824-5520', 'RW', '#FB923C', '#F8FAFC', 'ACTIVE'),
  ('TM-08', 'Cumilla Gladiators', 'Farhan Chowdhury', 'CMLG-291-8843', 'CG', '#2DD4BF', '#F5B700', 'ACTIVE')
ON CONFLICT (team_id) DO NOTHING;

INSERT INTO public.rules (display_order, category, title, body, status)
SELECT v.display_order, v.category, v.title, v.body, v.status
FROM (VALUES
  (1, 'Registration', 'রেজিস্ট্রেশন ও দল নিবন্ধন (Free Entry)', 'এই টুর্নামেন্টে কোনো এন্ট্রি ফি নেই (NO ENTRY FEE)। প্রতিটি প্লেয়ারকে অবশ্যই সঠিক Player Name, Club Name, eFootball User ID এবং পরিষ্কার প্রোফাইল ছবি প্রদান করতে হবে। ভুয়া তথ্য বা ডুপ্লিকেট একাউন্ট ব্যবহার করলে সরাসরি বাতিল করা হবে।', 'ENABLED'),
  (2, 'Format', 'ডাবল রাউন্ড-রবিন ফরম্যাট (Double Round-Robin)', 'লিগ পর্বে প্রতিটি টিম অন্য প্রতিটি টিমের সাথে দুইবার (Home & Away) খেলবে। পয়েন্ট হিসাব: জয় = ৩ পয়েন্ট, ড্র = ১ পয়েন্ট, পরাজয় = ০ পয়েন্ট। সমান পয়েন্ট হলে ক্রমানুসারে Goal Difference (GD), Goals For (GF), এবং Club Name বিবেচনা করা হবে।', 'ENABLED'),
  (3, 'Match Settings', 'অফিশিয়াল ম্যাচ সেটিংস (Match Settings)', E'প্রতিটি ম্যাচের জন্য নির্ধারিত সেটিংস অবশ্যই মেনে চলতে হবে:\n• Match Time: 8 Min\n• Injuries: Off\n• Extra Time: Off (লিগ পর্বে) | Penalty: Off\n• Condition: Normal', 'ENABLED'),
  (4, 'Network', 'নেটওয়ার্ক ও ডিসকানেকশন নিয়ম (Disconnection Policy)', 'ম্যাচ চলাকালীন সংযোগ বিচ্ছিন্ন হলে প্রতিটি টিম স্কোর যাই হোক না কেন সর্বোচ্চ ১টি অতিরিক্ত সুযোগ (1 Extra Chance) পাবে। পুনরায় ডিসকানেক্ট হলে প্রতিপক্ষকে ১-০ গোলে ডিফল্ট বিজয়ী ঘোষণা করা হবে। ইচ্ছাকৃত Rage Quit করলে সরাসরি পরাজয় হিসেবে গণ্য হবে।', 'ENABLED'),
  (5, 'Submission', 'সময়নিষ্ঠা ও স্কোর সাবমিশন (Score Lock & Proof)', 'নির্ধারিত Asia/Dhaka সময়ে ম্যাচ শুরু করতে হবে। ম্যাচ শেষ হওয়ার পর স্পষ্ট স্ক্রিনশট প্রমাণ রেখে My Team ড্যাশবোর্ড থেকে স্কোর (0-99) সাবমিট করুন। সাবমিট করার পর স্কোরটি স্থায়ীভাবে লক হয়ে যাবে; কোনো ভুল হলে কেবলমাত্র টুর্নামেন্ট অ্যাডমিন তা সংশোধন করতে পারবেন।', 'ENABLED'),
  (6, 'Fair Play', 'ফেয়ার প্লে ও শৃঙ্খলা (Fair Play & Admin Authority)', 'ব্যাক-পাসিং, সময় নষ্ট করা, গেম গ্লিচ/বাগ ব্যবহার, বা অশালীন ভাষা সম্পূর্ণ নিষিদ্ধ। টুর্নামেন্টের যেকোনো বিতর্ক, নিয়ম লঙ্ঘন বা নকআউট সিডিং বিষয়ে টুর্নামেন্ট অ্যাডমিন (Md. Julhash Uddin)-এর সিদ্ধান্তই চূড়ান্ত।', 'ENABLED')
) AS v(display_order, category, title, body, status)
WHERE NOT EXISTS (SELECT 1 FROM public.rules);

INSERT INTO public.hall_of_fame (
  season_label, club_name, player_name, runner_up_club, runner_up_player, photo_url, scoreline, notes
)
SELECT v.season_label, v.club_name, v.player_name, v.runner_up_club, v.runner_up_player, v.photo_url, v.scoreline, v.notes
FROM (VALUES
  ('Season 1', 'Dhaka Dynamos FC', 'Md. Julhash Uddin', 'Sylhet Strikers SC', 'Rakibul Hasan', '/src/assets/images/hall_of_fame_champion_1798265465306.jpg', '3 - 2', 'Inaugural Master League champion after an unbeaten final stretch and dramatic 88th-minute winner.'),
  ('Season 1 · Golden Boot', 'Rajshahi Royals', 'Mehedi Karim', 'Chattogram Mariners', 'Tanvir Ahmed', '', '34 Goals', 'Top scorer award across 14 Double Round-Robin league fixtures.')
) AS v(season_label, club_name, player_name, runner_up_club, runner_up_player, photo_url, scoreline, notes)
WHERE NOT EXISTS (SELECT 1 FROM public.hall_of_fame);

-- Sample opening fixtures anchored to current Asia/Dhaka date
WITH d AS (
  SELECT (now() AT TIME ZONE 'Asia/Dhaka')::date AS today
)
INSERT INTO public.matches (
  match_id, stage, round_number, match_date, match_time,
  home_team_id, away_team_id, home_score, away_score,
  match_status, is_locked, submitted_by, submission_date, updated_by
)
SELECT * FROM (
  SELECT 'M-001', 'LEAGUE', 1, (SELECT today - 1 FROM d), '20:00', 'TM-01', 'TM-02', 3, 1, 'Completed', true, 'seed', (SELECT today - 1 FROM d), 'seed'
  UNION ALL SELECT 'M-002', 'LEAGUE', 1, (SELECT today - 1 FROM d), '20:45', 'TM-03', 'TM-04', 2, 2, 'Completed', true, 'seed', (SELECT today - 1 FROM d), 'seed'
  UNION ALL SELECT 'M-003', 'LEAGUE', 1, (SELECT today - 1 FROM d), '21:30', 'TM-05', 'TM-06', 1, 2, 'Completed', true, 'seed', (SELECT today - 1 FROM d), 'seed'
  UNION ALL SELECT 'M-004', 'LEAGUE', 1, (SELECT today - 1 FROM d), '22:15', 'TM-07', 'TM-08', 0, 1, 'Completed', true, 'seed', (SELECT today - 1 FROM d), 'seed'
  UNION ALL SELECT 'M-005', 'LEAGUE', 2, (SELECT today FROM d), '20:00', 'TM-01', 'TM-03', 1, 0, 'Live', false, NULL, NULL, 'seed'
  UNION ALL SELECT 'M-006', 'LEAGUE', 2, (SELECT today FROM d), '20:45', 'TM-02', 'TM-04', 2, 1, 'Live', false, NULL, NULL, 'seed'
  UNION ALL SELECT 'M-007', 'LEAGUE', 2, (SELECT today FROM d), '21:30', 'TM-05', 'TM-07', NULL, NULL, 'Upcoming', false, NULL, NULL, 'seed'
  UNION ALL SELECT 'M-008', 'LEAGUE', 2, (SELECT today FROM d), '22:15', 'TM-06', 'TM-08', NULL, NULL, 'Upcoming', false, NULL, NULL, 'seed'
  UNION ALL SELECT 'M-009', 'LEAGUE', 3, (SELECT today + 1 FROM d), '20:00', 'TM-01', 'TM-04', NULL, NULL, 'Upcoming', false, NULL, NULL, 'seed'
  UNION ALL SELECT 'M-010', 'LEAGUE', 3, (SELECT today + 1 FROM d), '20:45', 'TM-02', 'TM-03', NULL, NULL, 'Upcoming', false, NULL, NULL, 'seed'
  UNION ALL SELECT 'M-011', 'LEAGUE', 3, (SELECT today + 1 FROM d), '21:30', 'TM-05', 'TM-08', NULL, NULL, 'Upcoming', false, NULL, NULL, 'seed'
  UNION ALL SELECT 'M-012', 'LEAGUE', 3, (SELECT today + 1 FROM d), '22:15', 'TM-06', 'TM-07', NULL, NULL, 'Upcoming', false, NULL, NULL, 'seed'
) s
ON CONFLICT (match_id) DO NOTHING;
