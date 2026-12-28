-- Actor- and state-specific indexes. Keep private objects out of public indexes.
CREATE UNIQUE INDEX IF NOT EXISTS linked_identity ON account("providerId","accountId");
CREATE INDEX IF NOT EXISTS since_owner ON posts(owner,hidden,time);
CREATE INDEX IF NOT EXISTS by_commenter ON replies(owner,hidden);
CREATE INDEX IF NOT EXISTS published_by_project ON announcements(project,hidden,time);
CREATE INDEX IF NOT EXISTS version_history ON versions(project,decision,time);
CREATE INDEX IF NOT EXISTS account_attachments ON files(owner,status,time);
CREATE INDEX IF NOT EXISTS open_reports ON reports(closed,time);
CREATE INDEX IF NOT EXISTS counter_expiry ON counters(expires);
CREATE TABLE IF NOT EXISTS requests (owner TEXT NOT NULL, id TEXT NOT NULL, result TEXT NOT NULL, time INTEGER NOT NULL, PRIMARY KEY(owner,id));
ALTER TABLE publications ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE publications ADD COLUMN title TEXT NOT NULL DEFAULT '';
ALTER TABLE versions ADD COLUMN updated INTEGER;
ALTER TABLE projects ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE projects ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
ALTER TABLE posts ADD COLUMN edited INTEGER;
ALTER TABLE replies ADD COLUMN edited INTEGER;
CREATE TABLE IF NOT EXISTS cleanup (object TEXT PRIMARY KEY, time INTEGER NOT NULL);
