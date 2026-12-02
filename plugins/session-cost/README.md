# Session Cost (session-cost)

Sotto la casella del prompt, tra le etichette in basso, il totale dei token spesi nella sessione (per esempio `142.536 token`). Conta tutti i turni, anche quelli dei subagenti: input, output, cache letta e cache scritta.

Sotto ogni risposta di Claude, una riga con quanto è costato quel turno in euro e quanti token ha usato (per esempio `€ 0,007 · 16.149 token`). Il costo è una stima a prezzi API, non un addebito.

Comandi:

- `/session-cost`: i token della sessione divisi per tipo e il costo stimato.
- `/session-cost rate <valore>`: fissa a mano gli euro per 1 dollaro (es. `/session-cost rate 0,92`).
- `/session-cost rate auto`: torna al cambio del giorno, preso dalla BCE tramite `api.frankfurter.app` (se non è raggiungibile resta l'ultimo salvato, o 0,86).

Da verificare: la posizione a schermo del totale dei token non è ancora stata vista in un'app.

## Installazione

```
/plugin install session-cost --marketplace Kaitenjo/claude-kit
```
