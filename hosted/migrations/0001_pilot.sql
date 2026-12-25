-- Dedicated Panda D1 database, never shared with another project.
CREATE TABLE accounts (
  id TEXT PRIMARY KEY, credential_hash TEXT NOT NULL UNIQUE,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)), created_at INTEGER NOT NULL
);
CREATE TABLE sessions (
  hash TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX session_owner ON sessions(owner,expires);
CREATE TABLE blogs (
  slug TEXT PRIMARY KEY, owner TEXT NOT NULL UNIQUE REFERENCES accounts(id),
  title TEXT NOT NULL, description TEXT NOT NULL, lang TEXT NOT NULL,
  footer INTEGER NOT NULL DEFAULT 0, mascot INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, layout TEXT NOT NULL DEFAULT 'auto',
  design TEXT NOT NULL DEFAULT 'classic', custom_css TEXT NOT NULL DEFAULT '',
  branding INTEGER NOT NULL DEFAULT 1 CHECK(branding=1),
  generation INTEGER NOT NULL DEFAULT 0, deployed_generation INTEGER NOT NULL DEFAULT -1,
  CHECK(length(slug) BETWEEN 1 AND 64)
);
CREATE TABLE posts (
  blog TEXT NOT NULL REFERENCES blogs(slug), slug TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 2147483647),
  title TEXT NOT NULL, body TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('draft','published','withdrawn')),
  published_at TEXT, tags TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('post','page')),
  pinned INTEGER NOT NULL CHECK(pinned IN (0,1)), PRIMARY KEY(blog,slug)
);
CREATE TABLE revisions (
  blog TEXT NOT NULL, slug TEXT NOT NULL, revision INTEGER NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
  state TEXT NOT NULL, published_at TEXT, tags TEXT NOT NULL, kind TEXT NOT NULL, pinned INTEGER NOT NULL,
  PRIMARY KEY(blog,slug,revision), FOREIGN KEY(blog,slug) REFERENCES posts(blog,slug)
);
CREATE TABLE public_revisions (
  blog TEXT NOT NULL, slug TEXT NOT NULL, revision INTEGER NOT NULL,
  PRIMARY KEY(blog,slug), FOREIGN KEY(blog,slug,revision) REFERENCES revisions(blog,slug,revision)
);
CREATE TRIGGER accounts_pilot_cap BEFORE INSERT ON accounts
WHEN (SELECT count(*) FROM accounts)>=20 BEGIN SELECT RAISE(ABORT,'Pilot account quota reached'); END;
CREATE TRIGGER posts_pilot_cap BEFORE INSERT ON posts
WHEN NOT EXISTS(SELECT 1 FROM posts WHERE blog=NEW.blog AND slug=NEW.slug)
 AND (SELECT count(*) FROM posts WHERE blog=NEW.blog)>=25 BEGIN SELECT RAISE(ABORT,'Pilot post quota reached'); END;
CREATE TRIGGER revision_append_insert AFTER INSERT ON posts BEGIN
 INSERT INTO revisions VALUES(NEW.blog,NEW.slug,NEW.revision,NEW.title,NEW.body,NEW.state,NEW.published_at,NEW.tags,NEW.kind,NEW.pinned);
 INSERT INTO public_revisions SELECT NEW.blog,NEW.slug,NEW.revision WHERE NEW.state='published';
 UPDATE blogs SET generation=generation+1 WHERE slug=NEW.blog AND NEW.state!='draft';
END;
CREATE TRIGGER revision_append_update AFTER UPDATE ON posts BEGIN
 INSERT INTO revisions VALUES(NEW.blog,NEW.slug,NEW.revision,NEW.title,NEW.body,NEW.state,NEW.published_at,NEW.tags,NEW.kind,NEW.pinned);
 INSERT INTO public_revisions SELECT NEW.blog,NEW.slug,NEW.revision WHERE NEW.state='published'
 ON CONFLICT(blog,slug) DO UPDATE SET revision=excluded.revision;
 DELETE FROM public_revisions WHERE blog=NEW.blog AND slug=NEW.slug AND NEW.state='withdrawn';
 DELETE FROM revisions WHERE blog=NEW.blog AND slug=NEW.slug AND revision<=NEW.revision-20
 AND revision NOT IN (SELECT revision FROM public_revisions WHERE blog=NEW.blog AND slug=NEW.slug);
 UPDATE blogs SET generation=generation+1 WHERE slug=NEW.blog AND NEW.state!='draft';
END;
