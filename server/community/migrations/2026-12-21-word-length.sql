-- Test board word length, 2026-12-21. Run once against the existing database.
-- Additive: existing rows keep words=0 and the board shows a dash for them.
-- The average is chars/words, computed on read, so no backfill is needed.
ALTER TABLE community_lessons ADD COLUMN words INTEGER NOT NULL DEFAULT 0;
