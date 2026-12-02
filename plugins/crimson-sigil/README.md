# Crimson Sigil (crimson-sigil)

Tema rosso e nero per l'app desktop e mobile di Claude Code:

- **Sfondo:** una rete continua di rami spinosi in stile cyber sigilism che copre tutta la finestra. Ci sono anche stelle a quattro punte e due ornamenti neo-tribali capovolti. La rete pulsa piano di luce rossa e le stelle brillano a turno.
- **Senza vetro:** lo sfondo si vede nitido dietro la chat. Le barre laterali restano scure: è l'app a decidere dove mettere il vetro, e un tema non può renderle trasparenti.
- **Sotto il prompt:** la fascia sotto la casella è un colore pieno dell'app. Lo sfondo sfuma verso quel colore, così i rami non vengono tagliati di netto.
- **Colori:** superfici nere con un riflesso rosso, testo chiaro, rosso cremisi come colore principale.
- **Messaggi:** i tuoi su fondo cremisi con bordo rosso acceso, quelli di Claude su nero con bordo rosso scuro.

Il terminale e gli editor non disegnano i temi: lì non cambia nulla.

## Installazione

```
/plugin install crimson-sigil --marketplace Kaitenjo/claude-kit
```

## Rigenerare lo sfondo

Lo sfondo è generato da `tools/make_scene.py`. Lo script riscrive da solo `hooks/scene.ts`:

```
cd tools && python3 make_scene.py 3 96
```

Il primo numero è il seme casuale: cambiandolo ottieni una rete diversa. Il secondo è la distanza media tra i nodi: più alto vuol dire celle più grandi.
