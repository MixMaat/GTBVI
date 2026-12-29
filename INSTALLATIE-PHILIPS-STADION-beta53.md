# GTBVI 2.0.0-beta.53 – Philips Stadion

Uitpakken over beta.52. Deze kleine patch bevat alleen gewijzigde bestanden.

- PSV-publiek in Philips Stadion is 50% groter dan beta.52 (0,42 in plaats van 0,28 maal de hoogte tot de veldrand), in hoogte en breedte met behoud van beeldverhouding.
- Voeten en hekwerk blijven verankerd op 28% van de veldstrook. De laag groeit uitsluitend omhoog vanaf dit anker.
- Gedeelde renderer: Sprint 8 solo en multiplayer, Eigen Route en FTP-test. Parallax, rijrichting, Eindhoven, spelregels en trainerbesturing ongewijzigd.
- Previewtegel opnieuw gerenderd; regressietest en Reviewstudio bijgewerkt. Vijf omgevingen per spel blijven beschikbaar.
- Geen Supabase-migratie. Holland, stal en eigen trainingsuitzicht zijn vervolgwensen, geen onderdeel van deze patch.

Controles: 34 canvasrenders met echte WebP-assets op verschillende afstanden en formaten; gecontroleerd op richting, schaal, verankering en bestaande omgevingskeuzes. Picker gecontroleerd met DOM-stub. Gerichte TypeScript-controle renderer en syntaxcontrole Reviewstudio geslaagd. Volledige Vitest-suite, typecheck en build via GitHub Actions; geen volledige browsertest, online multiplayer- of fysieke trainertest uitgevoerd.
