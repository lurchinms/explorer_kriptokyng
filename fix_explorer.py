#!/usr/bin/env python3
import re, shutil, subprocess, sys

PATH = "internal/scanner/scanner.go"
src = open(PATH).read()
shutil.copy(PATH, PATH + ".bak")

def sub_once(pattern, repl, text, flags=0):
    new, n = re.subn(pattern, lambda m: repl, text, count=1, flags=flags)
    if n != 1:
        sys.exit(f"Pattern not found: {pattern[:60]}")
    return new

# 1. per-address recv/sent tracking
src = sub_once(
    r"var balancesToUpdate = make\(map\[string\]int64\)",
    """type balDelta struct{ recv, sent int64 }
	balancesToUpdate := make(map[string]*balDelta)
	getDelta := func(a string) *balDelta {
		if balancesToUpdate[a] == nil {
			balancesToUpdate[a] = &balDelta{}
		}
		return balancesToUpdate[a]
	}""", src)

# 2. inputs -> sent
src = sub_once(r"balancesToUpdate\[addrStr\] -= valueSat",
               "getDelta(addrStr).sent += valueSat", src)

# 3. outputs -> received
src = sub_once(r"balancesToUpdate\[addrStr\] \+= valueSat",
               "getDelta(addrStr).recv += valueSat", src)

# 4. apply loop
src = sub_once(
    r"for addr, delta := range balancesToUpdate \{.*?\n\t\}\n",
    """for addr, d := range balancesToUpdate {
		if d.recv != 0 || d.sent != 0 {
			s.updateAddressBalance(dbTx, network, addr, d.recv, d.sent, block.Time)
		}
	}
""", src, re.S)

# 5. replace updateAddressBalance
NEW_FN = '''func (s *Scanner) updateAddressBalance(dbTx *gorm.DB, network, addrStr string, recvSat, sentSat int64, blockTime int64) bool {
	netSat := recvSat - sentSat
	var addr models.Address
	result := dbTx.Where("address = ? AND network = ?", addrStr, network).First(&addr)

	if result.Error == gorm.ErrRecordNotFound {
		dbTx.Create(&models.Address{
			Address: addrStr, Network: network, Balance: netSat,
			TotalReceived: recvSat, TotalSent: sentSat, TxCount: 1,
			FirstSeenAt: blockTime, LastSeenAt: blockTime,
		})
		db.DB.Model(&models.Network{}).Where("symbol = ?", network).Updates(map[string]interface{}{
			"addr_count":         gorm.Expr("addr_count + 1"),
			"circulating_supply": gorm.Expr("circulating_supply + ?", netSat),
		})
		return true
	} else if result.Error == nil {
		dbTx.Model(&addr).Updates(map[string]interface{}{
			"balance":        gorm.Expr("balance + ?", netSat),
			"total_received": gorm.Expr("total_received + ?", recvSat),
			"total_sent":     gorm.Expr("total_sent + ?", sentSat),
			"tx_count":       gorm.Expr("tx_count + 1"),
			"last_seen_at":   blockTime,
		})
		if netSat != 0 {
			db.DB.Model(&models.Network{}).Where("symbol = ?", network).
				Update("circulating_supply", gorm.Expr("circulating_supply + ?", netSat))
		}
	}
	return false
}
'''
src = sub_once(r"func \(s \*Scanner\) updateAddressBalance\(.*?\n\}\n", NEW_FN, src, re.S)

open(PATH, "w").write(src)
print("Patched", PATH, "(backup:", PATH + ".bak)")

# 6. gofmt + build check
for cmd in (["gofmt", "-w", PATH], ["go", "build", "./..."]):
    r = subprocess.run(cmd, capture_output=True, text=True, cwd="backend" if cmd[0]=="go" else ".")
    print(" ".join(cmd), "->", r.returncode, r.stderr.strip())

# 7. Backfill SQL
open("backfill_addresses.sql", "w").write("""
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
""")
print('Wrote backfill_addresses.sql -> run: psql "$DATABASE_URL" -f backfill_addresses.sql')
