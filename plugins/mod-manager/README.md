# mod-manager

Pannello laterale ("Mods installate") con le mod installate: i plugin il cui `hooks/hooks.json` elenca un modulo di hook (`modules`), cioè codice che cambia l'interfaccia o il comportamento di Claude. I plugin fatti solo di skill, comandi, agenti o hook di shell non sono mod e non compaiono, e nemmeno quelli caricati solo per la sessione, di cui Claude non dice i file.

Per ogni mod: il titolo, la descrizione sotto e, a destra, uno switch verde acqua se accesa, grigio se spenta. Quando lo premi, il pallino mostra uno spinner mentre la mod cambia stato, poi scorre dall'altra parte; lo switch è di nuovo cliccabile appena arriva. Lo switch di mod-manager stessa, e quello di una mod che `claude plugin` non può cambiare, è sbiadito e non si preme. Nel terminale lo switch è disegnato a celle colorate.

Legge l'elenco con `claude plugin list --json` e cambia lo stato con `claude plugin enable` / `disable`, quindi serve il comando `claude` nel PATH.

Comando: `/mods` apre il pannello.

## Installazione

```
/plugin install mod-manager --marketplace Kaitenjo/claude-kit
```
