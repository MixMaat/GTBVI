# GTBVI - Stoepobjecten en Bearcat

Aanvullende patch bovenop GTBVI-Italie-Frankrijk-Vluchten-patch,
GTBVI-Vluchten-richtingscorrectie en GTBVI-Vluchten-burgerverkeer-correctie.
Pak uit in de repository-hoofdmap en overschrijf de bestaande bestanden.

## Correcties

- Alkmaar, Italie en Frankrijk: straatobjecten blijven gekoppeld aan hun
  stads-/landschapstegel (parallaxfactor 0,32). Het grondanker ligt nu op de
  bovenzijde van de stoep (0,94 x roadTop), in plaats van midden op de stoep
  (0,98 x roadTop). De stoep wordt daarna getekend om eventuele subpixelranden
  van de sprites te bedekken. De stoep behoudt factor 0,80, de weg factor 1.
  Dit werkt voor beide rijrichtingen, in alle spellen met deze gedeelde decors,
  inclusief multiplayer. De publiekslagen en arena's zijn ongewijzigd.
- Bearcat in solo Vluchten: verticale basispositie van 367 naar 362 logische
  canvaspixels, dus 5 pixels omhoog. De bestaande verticale bob (+/-2,5 px),
  horizontale beweging, grootte, wielanimatie, zwaailichten en voorgrondvolgorde
  blijven intact. De banden blijven ook bij de laagste positie boven de wegrand
  op y=368. FTP (dat een gewone politieauto tekent) blijft ongewijzigd.
- Geen wijzigingen in bewegingsrichtingen, assets, spelregels of multiplayerlogica.

## Controle

Strikte TypeScript-broncontrole met globale TypeScript en tijdelijke Vite-types
is geslaagd. Gerichte lokale smokecheck met gesimuleerde canvas- en image-objecten
(op basis van de werkelijke afbeeldingsafmetingen): 480 decorframes, 2748
objectankers en 240 Bearcat-frames (achtervolging, gepakt en ontsnapt) gecontroleerd.
Regressietests toegevoegd aan de Vitest-suite. De volledige Vitest-suite en
productiebuild zijn niet lokaal uitgevoerd; deze volgen via GitHub Actions.
Geen daadwerkelijke browser-, multiplayer- of fysieke trainertest uitgevoerd.
