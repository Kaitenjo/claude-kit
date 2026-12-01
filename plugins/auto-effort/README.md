# auto-effort

Sceglie automaticamente l'effort di ragionamento di Claude (low, medium, high, xhigh, max) in base alla richiesta dell'utente. Ogni prompt viene classificato: parole esplicite ("ultrathink", "pensa a fondo", "veloce") vincono; i casi chiari si risolvono con un'euristica; gli altri con una classificazione rapida del modello piccolo. L'effort scelto viene applicato alle richieste del loop principale e mostrato in una cella accanto al prompt (vista Code dell'app desktop e layout a schermo intero del terminale).

Comando: `/auto-effort on | off | status | lock <livello> | unlock`.

## Installazione

Su ogni computer:

```
/plugin install auto-effort --marketplace Kaitenjo/claude-kit
```

Aggiornamenti: `claude plugin marketplace update claude-kit`.
