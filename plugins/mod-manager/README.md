# mod-manager

Pannello laterale ("Mods installate") con le mod installate (i plugin che hanno un modulo di hook) e quelle caricate solo per la sessione: per ognuna il titolo, la descrizione sotto, a destra lo stato (abilitata o disabilitata) e uno switch animato per accenderla o spegnerla: il pallino scorre lungo la pista mentre la mod cambia stato. Legge l'elenco con `claude plugin list --json` e cambia lo stato con `claude plugin enable` / `disable`, quindi serve il comando `claude` nel PATH.

Comando: `/mods` apre il pannello.

## Installazione

```
/plugin install mod-manager --marketplace Kaitenjo/claude-kit
```
