# Herstelnotities – routekiezer en FTP-spelkeuze

## Oorzaak

De knoppen voor de speelwijze bevatten naast de zichtbare actienaam ook een toelichtende `<small>`-tekst. De bestaande bediening/tests zochten de knoppen op basis van een exacte `textContent`-match. Daardoor werd bijvoorbeeld `ALLEEN RIJDEN` niet gevonden, omdat de knoptekst ook de toelichting bevatte. Hetzelfde gold voor `ALLEEN SPELEN`. De vervolgtests voor de routekiezer en FTP-test liepen daardoor vast voordat de onderliggende functies werden bereikt.

## Wijzigingen

- De actienaam is nu de enige tekst binnen de knop.
- De toelichting staat als afzonderlijk element buiten de knop, met behoud van de vormgeving.
- De aanduiding 'Binnenkort beschikbaar' staat eveneens buiten de uitgeschakelde multiplayerknop.
- Bij Eigen Route wordt het tussenscherm vervangen door de routekiezer. Daardoor brengt de terugknop van de routekiezer de gebruiker rechtstreeks terug naar het hoofdmenu, zoals de bestaande navigatietest verwacht.
- `public/.nojekyll` is aanwezig.

## Validatie

- Gerichte TypeScript-controle van `src/app.ts` en `src/ui/routes-screens.ts` uitgevoerd met de project-strikte compileropties en een tijdelijke declaratie voor de Vite-buildvariabele `__APP_VERSION__`: geslaagd.
- Volledige Vitest-suite en productiebuild niet uitgevoerd: `npm ci` kon in deze uitvoeromgeving het npm-pakket `xmlchars@2.2.0` niet ophalen en de offline npm-cache bevat dit pakket niet.
- De route- en FTP-tests zijn niet lokaal opnieuw gedraaid. Laat GitHub Actions deze controles uitvoeren na upload.
