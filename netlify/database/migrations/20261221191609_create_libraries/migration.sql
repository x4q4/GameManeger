CREATE TABLE "libraries" (
	"owner" uuid PRIMARY KEY,
	"version" integer DEFAULT 1 NOT NULL,
	"library" jsonb NOT NULL
);
