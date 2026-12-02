# Session Cost (session-cost)

Quanto hai speso, in euro:

- **Sotto la casella del prompt**, tra le etichette in basso: il costo della sessione finora (per esempio `€ 0,083`).
- **Sotto ogni risposta di Claude**: una riga con il costo di quel turno, lavoro dei subagenti compreso (per esempio `€ 0,007`).

È una stima a prezzi API, non un addebito.

Il cambio dollaro/euro è quello del giorno, preso dalla BCE tramite `api.frankfurter.app`; se non è raggiungibile resta l'ultimo salvato, o 0,86.

## Installazione

```
/plugin install session-cost --marketplace Kaitenjo/claude-kit
```
