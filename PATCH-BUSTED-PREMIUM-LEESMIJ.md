# GTBVI - Premium BUSTED!

## Installatie
Pak deze aanvullende patch uit in de hoofdmap van GTBVI en overschrijf de bestaande bestanden. Gebaseerd op de bronversie na de patches grafische/dialogen-update, Italie/Frankrijk, Vluchten-richtingscorrectie, burgerverkeer-correctie en stoepobjecten/Bearcat-correctie. Geen nieuwe dependencies of backendwijzigingen.

## Animatie
- t=0: het spelresultaat staat vast, de muziek en sirene stoppen. De aangeleverde MP3 (5,12 s) wordt eenmaal afgespeeld, zonder loop. De audiomotor probeert het bestand vooraf te laden/decodeert het na de eerste gebruikersactie. Volume en mute blijven werken.
- 0-0,74 s: eenmalige gele flits (max. 48% dekking), daarna vloeiend weg. Geen herhaalde stroboscoop.
- 0-2,4 s: alleen de grafische bewegingen vertragen kwadratisch naar nul. De gemeten rit, score, afstandsresultaten en bestaande uitkomst veranderen niet door de extra animatie.
- 0-2,6 s: camera-inzoom tot 1,58x op het eigen personage, overgang naar monochroom. Een zachte vignette en donkere band zorgen voor leesbaarheid. De grote witte titel BUSTED! komt op vanaf 0,78 s.
- Vanaf 2,6 s: stilstaand eindbeeld. Vluchten solo: bestaande resultaatknop zichtbaar na 5,2 s, zodat het geluid kan uitspelen. Stoppen/afbreken blijft mogelijk. De andere spelvarianten behouden hun bestaande cooling-down en afloop. Reduced-motion-instelling: geen flits of camera-zoom.

De animatie is gekoppeld aan Vluchten solo, Speed, Achtervolging, FTP-afronding en Vluchten multiplayer (alleen wanneer de eigen rol vluchter is en politie wint). Een gewonnen wedstrijd of afgebroken wedstrijd triggert geen BUSTED-effect. Eerdere wereldrichtingen, Bearcat-hoogte en straatobjectcorrecties zijn behouden.

Het bestand `public/assets/audio/busted.mp3` is een exacte kopie van de door de gebruiker aangeleverde MP3. De bestandsnaam noemt 'no copyright', maar gebruiksrechten zijn niet geverifieerd. Controleer die voor publieke verspreiding.

## Verificatie
- Strikte TypeScript-broncontrole met globale TypeScript en tijdelijke Vite-types: geslaagd.
- Gerichte Node-smokechecks: 400 tijdlijnsamples, drie solo-verliessituaties (focus, stilstand, modelresultaat onveranderd), muziekstop, eenmalig afspelen en mute: geslaagd.
- Bestaande Mixmaat-dialoogsmoketests: 7 geslaagd.
- Eerdere decor/Bearcat-smokechecks: 480 decorframes, 2748 objectankers, 240 Bearcat-frames geslaagd.
- Geisoleerde Chromium-canvascontrole met synthetische testkleur: kleur, gele flits, uiteindelijke grijswaarde gecontroleerd. De volledige game kon niet via de lokale browser-URL worden gestart (navigatie geblokkeerd). De echte audio-uitvoer, fysieke trainer en online wedstrijd zijn niet end-to-end getest.
- Twee Vitest-testbestanden toegevoegd. Volledige Vitest-suite en productiebuild niet lokaal gedraaid; deze blijven via GitHub Actions lopen.
- YouTube-short en alternatieve watch-URL waren niet toegankelijk; het ontwerp volgt de opgegeven animatiewensen, niet een frame-voor-frame analyse van de video.
