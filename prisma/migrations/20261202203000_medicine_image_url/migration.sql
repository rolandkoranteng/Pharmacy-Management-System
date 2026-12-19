-- Store optional offline medicine photo data URL in SQLite (included automatically in .db backups)
ALTER TABLE "Medicine" ADD COLUMN "imageUrl" TEXT NOT NULL DEFAULT '';
