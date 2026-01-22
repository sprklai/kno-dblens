-- Add database_summary column to store high-level insights about the database
ALTER TABLE workspaces ADD COLUMN database_summary TEXT;
