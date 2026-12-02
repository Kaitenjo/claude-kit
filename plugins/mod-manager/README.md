# mod-manager

Pannello laterale ("Mods installate") con le mod installate (i plugin che hanno un modulo di hook) e quelle caricate solo per la sessione: per ognuna il titolo, la descrizione sotto, a destra uno switch per accenderla o spegnerla: verde acqua se accesa, grigio se spenta, con il pallino bianco che scorre quando lo premi (nel terminale lo switch è disegnato a caratteri). Legge l'elenco con `claude plugin list --json` e cambia lo stato con `claude plugin enable` / `disable`, quindi serve il comando `claude` nel PATH.

Comando: `/mods` apre il pannello.

## Installazione

```
/plugin install mod-manager --marketplace Kaitenjo/claude-kit
```
