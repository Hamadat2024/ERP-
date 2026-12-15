-- 0006_stage3_hardening.sql
-- Stage 3 Security & Accounting Hardening:
-- 1. Block UPDATE/DELETE on journal_lines belonging to posted journals (FIN 002)
-- 2. Enforce append-only immutability on erp.stock_moves (TECH FIN 001)

CREATE OR REPLACE FUNCTION erp.prevent_posted_journal_line_mutation()
RETURNS TRIGGER AS $$
DECLARE
  j_status TEXT;
BEGIN
  SELECT status INTO j_status FROM erp.journals WHERE id = OLD.journal_id;
  IF j_status = 'posted' THEN
    RAISE EXCEPTION 'Lines of posted journals are immutable (FIN 002)';
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_immutable_posted_journal_lines ON erp.journal_lines;
CREATE TRIGGER trg_immutable_posted_journal_lines
  BEFORE UPDATE OR DELETE ON erp.journal_lines
  FOR EACH ROW
  EXECUTE FUNCTION erp.prevent_posted_journal_line_mutation();

CREATE OR REPLACE FUNCTION erp.prevent_stock_move_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Stock movement history is append-only and immutable (TECH FIN 001)';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_immutable_stock_moves ON erp.stock_moves;
CREATE TRIGGER trg_immutable_stock_moves
  BEFORE UPDATE OR DELETE ON erp.stock_moves
  FOR EACH ROW
  EXECUTE FUNCTION erp.prevent_stock_move_mutation();
