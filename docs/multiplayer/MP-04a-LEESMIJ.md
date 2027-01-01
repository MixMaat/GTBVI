# MP-04a — tijdsynchronisatie en voorbereiding Realtime

Doel: een gedeelde serverklok voor online lobbies en wedstrijden, met behoud van MP-03b. De tweede stap (MP-04b) moet private Realtime-kanalen daadwerkelijk aansluiten. Er is in deze patch nog geen WebSocket-transport, geen wijziging in pollingfrequentie en geen servergestuurde pauze/hervatstatus. Geen nieuwe spelregels, assets, dependencies, versie of CI-workflows.

## Installatie

1. Vereist: versie 2.0.1 met MP-01 t/m MP-03b, inclusief uitgevoerd `scripts/apply-mp03b.mjs`. De eerder geïnstalleerde Supabase-rejoinfix blijft behouden.
2. Pak de ZIP in de repositoryroot uit.
3. Open de command prompt via GitHub Desktop (Repository > Open in Command Prompt). Voer `node scripts/apply-mp04a.mjs` uit.
4. Verwachte melding: `MP-04a: 4 bestaande bestanden gewijzigd. Controleer git diff en laat CI testen.` De installer controleert alle unieke bronankers vóór het schrijven. Bij afwijkingen stopt hij; forceer geen wijzigingen. Opnieuw uitvoeren op identieke geïntegreerde bron geeft 0 gewijzigde bestanden.
5. Controleer GitHub Desktop: vijf nieuwe en vier gewijzigde bestanden. Commit bijvoorbeeld `MP-04a: synchronize online match clocks and prepare private realtime`, push naar main en controleer Actions.

Er hoeven geen bestanden te worden verwijderd. Geen Supabase-mutaties nodig. De code is afgestemd op de eerdere MP-03a/03b-productiebestanden en de via GitHub zichtbare lobby-ankers; de webweergave van online.ts bevatte nog de oudere code. Git-checkout was vanuit deze omgeving niet mogelijk, dus de installer beschermt de actuele lokale bronbestanden.

## Wat de code doet

- `server-clock.ts`: per kamer een gedeelde monotone klok; meting begint na het ophalen van het toegangstoken, eindigt na het uitlezen van het RPC-antwoord. Bij een valide sample ligt de server-tijd op het moment van ontvangst (bij een stabiele klok) tussen de server-timestamp en die timestamp + totale roundtrip. Een venster van recente samples verfijnt de onzekerheid. Oude of conflicterende samples worden genegeerd. De bovengrens/ondergrens en RTT zijn beschikbaar via `clockReading(code)`; dit is geen fysieke meting en er worden geen nieuwe verzoeken verstuurd.
- `online.ts`: houdt per kamer de tijdwaarnemingen bij; valideert de bestaande RPC-antwoorden voordat een klokwaarneming wordt toegevoegd. De originele `reply.now` en RPC-signatures blijven ongewijzigd.
- `lobby-screen.ts`: gebruikt voor de online countdown en start de conservatieve ondergrens in plaats van Date.now + de laatst gemeten offset. Dezelfde klok gaat mee naar de bestaande tijdcallbacks van Sprint 8 en Vluchten. De Kluis-varianten gebruiken hem voor de gezamenlijke start, niet voor een herschreven spelengine. Lokale testlobby's blijven hun huidige tijdbron gebruiken. Bij gebrek aan een klokmeting is er geen geldige online starttijd; de bestaande verse servercontrole van MP-03b blijft van toepassing.
- `match-safety.ts` en `online-match-safety.ts`: koppelen de klok aan reeds gevalideerde eigen wedstrijdmetingen. Geen nieuwe trainercommando's, geen heractivering, geen wijziging in de 3/5-secondenbeveiliging of controlefrequentie. Een beëindigde wedstrijd wordt niet hervat.

De ondergrens voorkomt onder normale klokomstandigheden dat een halverwege geschatte serverklok te vroeg een start triggert. Niet gegarandeerd bij serverklokstappen, langdurige systeemopschorting of asymmetrische latency; de bestaande onafhankelijke verse servercontrole en watchdog blijven daarom essentieel. Een conservatieve start kan nog enige netwerkvertraging hebben. Er zijn geen prestatie- of latency-metingen op een echte verbinding uitgevoerd.

## Voorbereiding MP-04b — Realtime

Voer optioneel `MP-04-realtime-readonly.sql` in de Supabase SQL Editor uit. Drie afzonderlijke SELECT-statements, geen wijzigingen aan tabellen of policies. Graag resultaten van query 1 en 2 en de eventuele tabelnamen uit query 3. Een lege lijst policies/publicatietabellen is een mogelijke uitkomst, geen installatievereiste. Controleer later ook de instelling Allow public access in Realtime Settings (nu niet wijzigen).

Ontwerpvoorstel voor MP-04b:
- Private kanalen op basis van kamer/wedstrijdidentiteit, met server-side lidmaatschapscontrole, beperkte rechten en tokenvernieuwing. Bestaande tabellen blijven rechtstreeks afgeschermd.
- Eerst een servergeproduceerde melding van gewijzigde lobby/wedstrijdstatus, waarna de client de gezaghebbende status via het bestaande RPC leest. Geen ontvangen clientbericht als gezaghebbende trainerstatus behandelen. Bij uitval gecontroleerde terugval naar polling; voorkomen van dubbel uitgevoerde mutaties.
- Daarna meetgegevens/realtime transport per wedstrijd, met wedstrijd-ID, volgorde en verouderde berichten afwijzen, pas na testen van de autorisatie en veiligheidsgrenzen. Bij gebruik van private Broadcast-kanalen is de autorisatie in realtime.messages en de public/private instelling van Supabase van belang. Documentatie: https://supabase.com/docs/guides/realtime/authorization
- Servergestuurde pauze/hervatstatus vereist aanvullend protocol en gelijke spelstatus op alle apparaten. Tot die tijd blijft een veiligheidstrip definitief. De trainer mag ook in de toekomstige fase uitsluitend door expliciete lokale actie opnieuw worden geactiveerd.

## Teststatus

- 19 nieuwe tests: serverklok, jitter, ongeldige/late samples, twee klokorigins, beschermde wedstrijdwaarnemingen en RPC-integratie met gesimuleerde HTTP-antwoorden.
- 77/77 tests (58 eerdere multiplayer + 19 nieuwe) geslaagd in de geïsoleerde Node-omgeving; de testbestanden voor lokale uitvoering gebruiken node:test i.p.v. Vitest, en de gegenereerde JS-imports zijn voorzien van extensies. De patch zelf gebruikt Vitest. Eerdere geverifieerde bronfragmenten en een typefixture voor de lobbyintegratie zijn gebruikt, geen volledige repository.
- Gerichte strikte TypeScript-compilatie geslaagd. Installerscript op typefixture toegepast en idempotentie gecontroleerd.
- GitHub Actions moet de volledige repositorytests, TypeScript en productiebuild draaien. Nog niet uitgevoerd: live Supabase, end-to-end browser, Realtime, fysieke trainer of werkelijke netwerklatentie.

Minimale handmatige controle na groene CI: start met twee simulators (liefst aparte browserprofielen), controleer countdown en gelijke fase van Sprint 8 of Kluis Co-op, en herhaal één langdurige verbindingsonderbreking om te bevestigen dat MP-03b nog actief is. Gebruik geen echte trainers om uitval te testen voordat een afzonderlijke gecontroleerde veiligheidsproef is voorbereid. Niet alle praktijktests hoeven nu uitgevoerd te zijn om verder te ontwikkelen; de resterende veiligheidstests blijven een vrijgavevoorwaarde.
