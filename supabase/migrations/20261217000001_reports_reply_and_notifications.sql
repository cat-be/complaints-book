ALTER TABLE kzhip.content_reports
    ADD COLUMN IF NOT EXISTS seen_at timestamp without time zone NULL,
    ADD COLUMN IF NOT EXISTS admin_reply text NULL,
    ADD COLUMN IF NOT EXISTS replied_by bigint NULL REFERENCES kzhip.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS replied_at timestamp without time zone NULL;

UPDATE kzhip.content_reports
SET seen_at = COALESCE(reviewed_at, NOW())
WHERE status <> 'open' AND seen_at IS NULL;

ALTER TABLE kzhip.user_notifications
    ALTER COLUMN submission_id DROP NOT NULL;

ALTER TABLE kzhip.user_notifications
    ADD COLUMN IF NOT EXISTS type character varying(32) NOT NULL DEFAULT 'comment',
    ADD COLUMN IF NOT EXISTS report_id bigint NULL REFERENCES kzhip.content_reports(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS message text NULL;
