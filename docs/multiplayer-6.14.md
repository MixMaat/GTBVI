# Patch 6.14 – online lobby
Basis: commit 7ed20d476ee34ba199b7a13bb4876b6502191d90.

1. Open Supabase SQL Editor in het bestaande Wanted Ride-project. Controleer of een bestaande functie gtb_lobby_v1 uitsluitend voor GTBVI bedoeld is. Voer supabase/gtb_lobby_v1.sql uit. Deze maakt een aparte tabel en RPC; alleen verlopen kamers met de opgevraagde code worden verwijderd.
2. Zet Anonymous Sign-ins aan onder Authentication. Gebruik geen service-role of secret key.
3. GitHub Settings > Secrets and variables > Actions > Variables: VITE_GTB_SUPABASE_URL en VITE_GTB_SUPABASE_KEY (project-URL en publishable/anon key).
4. Upload de patch met behoud van paden, inclusief verborgen .github-map. Start de Pages workflow handmatig. Controleer tests en build in Actions.
5. Open Sprint 8 > Tegen elkaar op laptop en telefoon. Maak kamer, neem deel met code of link, verbind beide simulatoren, meld gereed, start countdown als host. Herhaal op mobiele data. Controleer ook verlaten, derde speler weigeren en offline singleplayer.

Dit is alleen een lobby, geen wedstrijd. Polling elke 1,5 s; klokcorrectie is indicatief. Anonieme identiteit is per geopende lobby; bij verlopen token opnieuw openen. Geen reconnect of per-speler heartbeat; achtergelaten kamers kunnen blijven bestaan zolang iemand pollt. Geen globale opruimtaak. Lokale testlobby blijft beschikbaar. FTP-menu, radio en spelmodules niet gewijzigd.

Tests: nieuwe transporttests toegevoegd, bestaande tests niet gewijzigd. npm ci offline mislukt wegens ontbrekende cache; online poging niet voltooid. Volledige tests, productiebuild, SQL en live verbinding niet uitgevoerd. Afzonderlijke TypeScript-controle van lobby en transport met globale tsc uitgevoerd (zie oplevering).
