p = "web/src/app/[network]/address/[address]/client-page.tsx"
s = open(p, newline="").read()
old_cls = 'entry.direction === "in" ? "text-emerald-400" : "text-rose-400"'
old_txt = '{entry.direction === "in" ? "+" : "-"}{satoshiToDisplay(entry.value)}'
assert old_cls in s and old_txt in s, "pattern not found"
spent = '(entry.direction === "out" || (entry.direction === "in" && entry.is_spent))'
s = s.replace(old_cls, f'{spent} ? "text-rose-400" : "text-emerald-400"')
s = s.replace(old_txt, '{' + spent + ' ? "-" : "+"}{satoshiToDisplay(entry.value)}')
open(p, "w", newline="").write(s)
print("done")
