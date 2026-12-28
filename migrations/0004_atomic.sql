-- A failed precondition aborts the whole D1 batch, including its notices.
CREATE TABLE IF NOT EXISTS preconditions (ok INTEGER NOT NULL CHECK(ok=1));
CREATE TRIGGER IF NOT EXISTS remove_precondition AFTER INSERT ON preconditions
BEGIN
 DELETE FROM preconditions WHERE rowid=NEW.rowid;
END;
CREATE UNIQUE INDEX IF NOT EXISTS unique_alias ON profiles(alias COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS open_versions ON versions(decision,time DESC);
CREATE INDEX IF NOT EXISTS public_sources ON publications(source,removed);
CREATE INDEX IF NOT EXISTS owner_files_by_ref ON files(owner,ref,purpose);
CREATE TABLE IF NOT EXISTS storage_reservation(id TEXT PRIMARY KEY, size INTEGER NOT NULL, expires INTEGER NOT NULL);
ALTER TABLE reports ADD COLUMN parent TEXT DEFAULT '';
ALTER TABLE files ADD COLUMN checksum TEXT;
ALTER TABLE publications ADD COLUMN checksum TEXT;
