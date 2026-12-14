-- Activity logs and request status history are append-only.
-- Nobody (including the application) can silently edit or delete them.
CREATE OR REPLACE FUNCTION p2p_block_history_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'History records in % are append-only and cannot be modified or deleted', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER activity_log_append_only
  BEFORE UPDATE OR DELETE ON "ActivityLog"
  FOR EACH ROW EXECUTE FUNCTION p2p_block_history_change();

CREATE TRIGGER request_status_history_append_only
  BEFORE UPDATE OR DELETE ON "RequestStatusHistory"
  FOR EACH ROW EXECUTE FUNCTION p2p_block_history_change();

CREATE TRIGGER approval_append_only
  BEFORE UPDATE OR DELETE ON "Approval"
  FOR EACH ROW EXECUTE FUNCTION p2p_block_history_change();
