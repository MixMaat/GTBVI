# Sprint 8 - Geldverdeling (6.14.5b)

Bron: `src/games/sprint8/geld.ts`, `model.ts` en `game.ts`. De berekeningen zijn niet gewijzigd.

| Ronde | Tegenstander | Winst |
|---|---|---:|
| 1 | Maya Cruz | $1.000 |
| 2 | Luna Reyes | $1.200 |
| 3 | Axel Stone | $1.400 |
| 4 | Sofia Vega | $1.600 |
| 5 | Kai Tanaka | $1.800 |
| 6 | Victor Kane | $2.000 |
| 7 | Dante Knox | $2.200 |
| 8 | Dante Knox | $3.000 |
| Totaal | | $14.200 |

De winnaar legt in 30 seconden de grootste spelafstand af. De spelerafstand wordt opgebouwd met 6 x max(0, vermogen)/FTP x tijdstap. De tegenstanderafstand gebruikt het doelvermogen en de rivalfactor. Afstanden worden voor de uitslag afgerond op 0,001 m. Moeilijkheid en niveau veranderen het doelvermogen, niet de prijzentabel.

Achterstand (%) = 100 x verschil / grootste afstand. De winnaar krijgt 100%; de verliezer krijgt afgerond op hele dollars: prijs x 0,8 x max(0, 1 - achterstand/20). Bij gelijkspel krijgen beiden 80%, behalve als beiden nul afstand hebben: dan beiden nul.

Voorbeeld finale: bij 100 tegen 95 m krijgt de winnaar $3.000 en de verliezer $1.800; bij 100 tegen 90 m $1.200; bij 100 tegen 80 m $0. Bij gelijkspel op 100 m krijgen beiden $2.400.

De eindbeloning is de som van de acht sprintbeloningen; geen extra geldbonus. Aantal gewonnen sprints wordt afzonderlijk bijgehouden. Titels op basis van totaal: Rookie < $4.260; Contender vanaf $4.260; Street Racer vanaf $7.100; Sprint Specialist vanaf $9.940; Vice City Champion vanaf $12.780.

Nieuwe dialoogregels tijdens warming-up: 0:34 Rico (grootste spelafstand), 1:02 Rico (volledige prijs), 1:18 Maya (verlies), 1:57 Jax (optelsom en finale). Bestaande regels blijven behouden.
