-- Delete in one owner-scoped, revision-CAS statement; the trigger atomically
-- removes public pointers and revisions, and queues withdrawal if needed.
CREATE TRIGGER post_delete_cleanup BEFORE DELETE ON posts BEGIN
 UPDATE blogs SET generation=generation+1 WHERE slug=OLD.blog
 AND EXISTS(SELECT 1 FROM public_revisions WHERE blog=OLD.blog AND slug=OLD.slug);
 DELETE FROM public_revisions WHERE blog=OLD.blog AND slug=OLD.slug;
 DELETE FROM revisions WHERE blog=OLD.blog AND slug=OLD.slug;
END;
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
ALTER TABLE blogs ADD COLUMN blocked_generation INTEGER NOT NULL DEFAULT -1;
-- Immutable row identity prevents an old tab from overwriting a deleted and
-- subsequently recreated slug that happens to have the same revision number.
ALTER TABLE posts ADD COLUMN identity TEXT NOT NULL DEFAULT '';
-- The old trigger ran on every UPDATE. Narrow it before backfilling so
-- existing draft/public revision rows are not duplicated or republished.
DROP TRIGGER revision_append_update;
CREATE TRIGGER revision_append_update AFTER UPDATE OF revision ON posts
WHEN NEW.revision > OLD.revision BEGIN
 INSERT INTO revisions VALUES(NEW.blog,NEW.slug,NEW.revision,NEW.title,NEW.body,NEW.state,NEW.published_at,NEW.tags,NEW.kind,NEW.pinned);
 INSERT INTO public_revisions SELECT NEW.blog,NEW.slug,NEW.revision WHERE NEW.state='published'
 ON CONFLICT(blog,slug) DO UPDATE SET revision=excluded.revision;
 DELETE FROM public_revisions WHERE blog=NEW.blog AND slug=NEW.slug AND NEW.state='withdrawn';
 DELETE FROM revisions WHERE blog=NEW.blog AND slug=NEW.slug AND revision<=NEW.revision-20
 AND revision NOT IN (SELECT revision FROM public_revisions WHERE blog=NEW.blog AND slug=NEW.slug);
 UPDATE blogs SET generation=generation+1 WHERE slug=NEW.blog AND NEW.state!='draft';
END;
UPDATE posts SET identity=lower(hex(randomblob(16))) WHERE identity='';
CREATE UNIQUE INDEX post_identity ON posts(identity);
