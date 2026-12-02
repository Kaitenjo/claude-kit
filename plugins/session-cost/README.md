# Session Cost (session-cost)

Mostra il costo stimato della sessione in euro (per esempio `€ 1,24`) tra le etichette sotto la casella del prompt, vicino al nome del modello. È una stima a prezzi API, non un addebito.

`/costo` apre un pannello di dettaglio con:

- il costo della sessione e dell'ultimo turno;
- i token dei turni: input, output, cache letta e scritta;
- il costo degli ultimi 14 giorni, sommato tra tutte le sessioni.

Il cambio dollaro/euro viene preso una volta al giorno dalla BCE tramite `api.frankfurter.app`. Se non è raggiungibile resta l'ultimo cambio salvato, o 0,86 se non ce n'è nessuno.

Comandi:

- `/costo`: apre il pannello.
- `/costo cambio <valore>`: fissa a mano gli euro per 1 dollaro (es. `/costo cambio 0,92`).
- `/costo cambio auto`: torna al cambio giornaliero della BCE.

Da verificare: la posizione a schermo dell'etichetta in euro non è ancora stata vista in un'app.

## Installazione

```
/plugin install session-cost --marketplace Kaitenjo/claude-kit
```
