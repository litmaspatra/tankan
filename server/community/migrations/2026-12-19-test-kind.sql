-- Test leaderboard, 2026-12-19. Run once against the existing database.
-- Existing rows become kind='practice', so the Practice board keeps exactly
-- the same set of results it has today.
ALTER TABLE community_lessons ADD COLUMN kind TEXT NOT NULL DEFAULT 'practice';
ALTER TABLE community_lessons ADD COLUMN duration INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS community_lesson_kind ON community_lessons(kind,completed_at DESC,accuracy DESC);
