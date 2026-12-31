
BEGIN;
UPDATE addresses a SET
  total_received = COALESCE((SELECT SUM(o.value) FROM transaction_outputs o
                             WHERE o.address = a.address AND o.network = a.network), 0),
  total_sent     = COALESCE((SELECT SUM(i.value) FROM transaction_inputs i
                             WHERE i.address = a.address AND i.network = a.network), 0);
UPDATE addresses SET balance = total_received - total_sent;
UPDATE networks n SET circulating_supply =
  COALESCE((SELECT SUM(balance) FROM addresses a WHERE a.network = n.symbol), 0);
COMMIT;
