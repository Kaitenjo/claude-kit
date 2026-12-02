# auto-effort

Sceglie automaticamente l'effort di ragionamento di Claude (low, medium, high, xhigh, max) in base alla richiesta dell'utente. Le parole esplicite ("ultrathink", "pensa a fondo", "veloce") vincono. Per gli altri prompt un modello giudica con quattro domande, in ordine, fermandosi al primo sì:

1. È un lavoro di botta e risposta o un compito semplice? **low**
2. Un errore nascosto costerebbe soldi, un cliente, fiducia o una decisione sbagliata? **high**
3. È un lavoro lungo, difficile e critico, affidato senza tempo per rispondere a domande? **xhigh** (**max** solo se il prompt chiede il lavoro più profondo possibile e dice che è critico)
4. Tutto il resto, e nel dubbio: **medium**

Un compito lungo non è per forza high; un prompt che fa modificare codice, file o dati non è mai low. Una risposta breve come "sì, vai" viene giudicata in base al lavoro che avvia, leggendo l'ultima risposta di Claude. Se il modello non risponde, l'effort è medium.

L'effort scelto viene applicato alle richieste del loop principale e mostrato in una riga nella chat, sopra la risposta di Claude.

Comando: `/auto-effort on | off | status | lock <livello> | unlock`.

## Installazione

Su ogni computer:

```
/plugin install auto-effort --marketplace Kaitenjo/claude-kit
```

Aggiornamenti: `claude plugin marketplace update claude-kit`.
