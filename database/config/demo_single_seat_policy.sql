-- Reversible data-config proposal for the demo event only; this is not a migration.
-- It changes no schema, prices, seat inventory, companion policy, or active holds.
DO $$
DECLARE
  current_minimum integer;
BEGIN
  SELECT min_seats INTO current_minimum
  FROM sb_hold.events
  WHERE id = 'enea-demo-alt'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expected demo event enea-demo-alt to exist';
  END IF;

  IF current_minimum IS DISTINCT FROM 1 THEN
    UPDATE sb_hold.events
    SET min_seats = 1,
        version = version + 1
    WHERE id = 'enea-demo-alt';
  END IF;
END;
$$;
