# MP-03a - Authenticatieherstel en eerste veiligheidscontrole

Basis: GTBVI 2.0.1, MP-02. De actuele main-bron van `online.ts?plain=1` bevat LobbySession; de aangeleverde MP-02 ZIP is gebruikt als exacte basis voor het gewijzigde bestand. Geen versieverhoging, geen nieuwe dependencies, geen wijzigingen aan assets, spelregels, singleplayer, trainerdriver of GitHub-workflows.

## Installatie

1. Zorg dat MP-02 is verwerkt en de bestaande GitHub Actions groen zijn.
2. Pak deze ZIP uit in de lokale GTBVI-repository en overschrijf alleen `src/services/multiplayer/online.ts`. De andere bestanden zijn nieuw.
3. Controleer in GitHub Desktop dat de bestaande MP-02-sessiemodule behouden blijft. Als `online.ts` sinds MP-02 lokaal is gewijzigd, vergelijk dan eerst de diff.
4. Commit en push naar main. Voorstel: `MP-03a: recover online identity and validate vault state`.
5. Laat de bestaande GitHub Actions de volledige testset, typecheck en build uitvoeren.

## Werking

- Een `OnlineIdentity` per online lobby-instantie; geen aanmelding tijdens import/opstart van de app. De module kent geen spelnamen en wordt door alle bestaande online adapters gedeeld.
- Vernieuwt het toegangstoken op aanvraag kort voor de vervaldatum; deelt een lopend refreshverzoek, gebruikt het nieuwe refresh-token en controleert dat de UID gelijk blijft.
- Bij HTTP 401 markeert de transportlaag alleen het daadwerkelijk geweigerde token als verlopen. Een vertraagde 401 kan een nieuwer token niet ongeldig maken.
- Geen automatische herhaling van lobbycommando's, startverzoeken of meetgegevens. Een volgende reguliere poll/expliciete aanvraag gebruikt de herstelde identiteit. Geen automatische join of nieuwe wedstrijd.
- Auth-timeout 5 s; na tijdelijke auth-fout minimaal 1,5 s tussen nieuwe auth-pogingen. Definitief geweigerde refresh (400/401/403) of gewijzigde UID blokkeert de identiteit; er wordt niet ongemerkt een andere gebruiker aangemaakt.
- Tokens blijven uitsluitend in het geheugen. Herladen van een pagina, weggooien van een lobby-instantie of verlopen serverkamer is geen ondersteund wedstrijdherstel.
- Online kluisreacties worden gevalideerd voordat de UI de moeilijkheid gebruikt om lokaal een ERG-doel af te leiden. Ongeldige moeilijkheid, ontbrekende/ongeldige velden en ongeldige meetgegevensstructuur worden als verbindingsfout behandeld. Dit is geen volledige servervalidatie van alle spelregels. Een geldige moeilijkheid blijft onder het bestaande spelbeleid vallen.
- Geen wijziging van de bestaande lease, watchdog, safeStop, weerstand of automatische hervatting. De bestaande spelspecifieke timeoutregels blijven geldig.

## Afzonderlijke Supabase-correctie (optioneel voor deze clientpatch)

Uit de MP-02-export blijkt dat een herhaald `join` van een reeds aanwezige speler ook door de algemene reset van gereedmeldingen en `startsAt` loopt. De clientpatch gebruikt zelf geen automatische join; daarom is een SQL-wijziging niet vereist voor de frontend. De optionele `MP-03-lobby-rejoin.sql` corrigeert dit bestaande servergedrag: een herhaald join door een geauthenticeerd bestaand kamerlid wordt behandeld als read. Nieuwe leden doorlopen dezelfde bestaande validatie. Er worden geen nieuwe rollen, tabellen of toegangsrechten toegevoegd. De wijziging is gericht op de live lobbyfunctie uit de aangeleverde MP-02-export (body MD5 `e4523d9ad1015619285303ddd01c9fa5`). De SQL weigert een afwijkende definitie, controleert het unieke invoegpunt, eigenaar/ACL/security-definer/configuratie en rolt bij fouten terug. Opnieuw uitvoeren op de exact gepatchte functie is een no-op.

Alleen uitvoeren in Supabase SQL Editor wanneer er geen actieve wedstrijden zijn, na controle van de GitHub-tests. Dit is een wijziging, geen read-only query. Bij afwijkende hash niet forceren. SQL is niet lokaal in PostgreSQL uitgevoerd; de invoeglocatie is statisch gecontroleerd tegen de live export. Er is niets aan de live database gewijzigd. Controleer na uitvoering met een aparte read-only query indien het SQL-dashboard geen tabel toont:

```sql
select md5(prosrc) as body_fingerprint,
       strpos(prosrc, 'MP-03: a repeated join') > 0 as rejoin_fix_present,
       prosecdef as security_definer
from pg_proc
where oid=to_regprocedure('public.gtb_lobby_v1(integer,text,text,jsonb)');
```

Verwacht `true` voor beide booleans. Deel de uitkomst of eventuele fout. De bestaande SQL-installatiebestanden zijn niet overschreven; bij een toekomstige herinstallatie van de oude lobbyfunctie vervalt deze correctie en moet de migratie opnieuw worden beoordeeld.

## Lokale controles

- 16 nieuwe scenario's (13 identiteit/transport, 3 kluisvalidatie) geslaagd.
- 6 MP-01 en 12 MP-02 scenario's geslaagd; totaal 34/34.
- Strikte TypeScript-controle geslaagd in een geisoleerde omgeving met TypeScript 5.8.3, de nieuwe broncode, de overgenomen lobby/protocol/sessiecode en de gelezen interface-definities voor wedstrijdadapters.
- De tests zijn lokaal uitgevoerd via Node 22.16/node:test (alleen de test-runnerimport en gecompileerde relatieve importextensies aangepast in de testomgeving); in de ZIP staan Vitest-tests voor de repository.
- Git-checkout/Raw-download niet beschikbaar door DNS/netwerkbeperking in de container. Volledige repositorybuild, echte Vitest-suite, live Supabase, SQL-uitvoering en fysieke trainer niet uitgevoerd.

## MP-03b - nog open: uniforme wedstrijdveiligheid en herstel

In de huidige bron zijn `DeviceManager`-leases en een standaard watchdog van 3 seconden aanwezig; Kluis en Vluchten hebben een eigen netwerkverliespad van circa 10 seconden, Sprint 8 een langere wedstrijd-timeout van circa 30 seconden. Een vastgelopen call kan de lease eerder laten verlopen; snelle herhaalde fouten kunnen de lease langer actief houden. De bestaande UI van Kluis/Vluchten kan geen vrijgegeven lease veilig opnieuw verwerven. Sprint 8 heeft een andere besturingsroute. De lobby-countdown kan op een oud snapshot gebaseerd zijn als er net netwerkverlies optreedt. Deze situaties moeten in een volgende integratiepatch worden afgehandeld met een gedeelde lokale veiligheidsstatus, gecontroleerde actuele wedstrijdreferentie en expliciete hervatting (nooit automatisch opnieuw weerstand activeren). Geen host-overname, browser-reload herstel of uniforme resultaatverwerking in MP-03a.

Praktijkacceptatie voor MP-03b: twee simulators, kort en lang internetverlies, verlies tijdens countdown, Bluetooth-verlies, verborgen tabblad, stop/leave tijdens pending RPC, definitieve auth-fout, handmatige hervatting met nieuwe lease, wedstrijd-ID ongewijzigd, geen dubbele resultaten. Daarna pas gecontroleerde fysieke trainertests. Test deze clientpatch eerst zonder fysieke trainers.
