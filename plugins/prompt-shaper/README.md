# Prompt Shaper (prompt-shaper)

Riconosce un prompt disordinato e propone di riscriverlo in quattro parti:

```
## Il lavoro da fare
## Il perché
## I paletti
## Definition of done
```

Come funziona:

- Interviene solo sui prompt che scrivi tu e che superano i 140 caratteri. Restano fuori i comandi `/` e i prompt brevi, che raramente sono confusi.
- Un modello giudica se il prompt è disordinato: richiesta sepolta o sparsa, più richieste intrecciate, motivi, limiti e risultato atteso mescolati senza ordine. Se il prompt è già chiaro, passa così com'è.
- Se è disordinato, lo riscrive usando solo ciò che hai scritto, senza inventare nulla. Una parte che manca viene segnata come "Non indicato.".
- Ti mostra la versione riscritta e ti chiede se usarla o inviare l'originale. Senza il tuo sì il prompt non cambia, e se chiudi la domanda parte l'originale.

Ogni prompt giudicato costa una chiamata a Claude Sonnet 5.5 con effort low, e Claude parte qualche secondo dopo.

Comando: `/prompt-shaper on | off`.

## Installazione

```
/plugin install prompt-shaper --marketplace Kaitenjo/claude-kit
```
