# GTBVI 2.0.1 - Radiofix Minister of Funk

Pak deze ZIP uit in de hoofdmap van de repository na de 2.0.1-updatepatch. Overschrijf bestaande bestanden. Het versienummer blijft 2.0.1.

- Nieuwe radiozender: Minister of Funk, direct na Half-Time Stad FM en voor Sunset Beat 101 (positie 10 van 22).
- De volledige aangeleverde mix blijft behouden: 47:39,44, MP3 stereo, 32 kHz, 64 kbit/s, 22.875.915 bytes (22,88 MB decimaal). Geen inkorting; lagere bitrate en samplefrequentie om onder 25 MB te blijven.
- Bestaande radio-engine, volume, dempen, pauze, ducking, loop en zenderwisseling blijven van toepassing. Net als de andere MP3-zenders wordt het bestand niet door de service worker gecachet; een netwerkverbinding is nodig.
- Playbook en Reviewstudio bijgewerkt; geen overige spelwijzigingen.

Controle: ffprobe bevestigt de volledige duur, het formaat en de bestandsgrootte. Strikte TypeScript-controle van de audio-engine met een tijdelijke Vite-typedeclaratie geslaagd. Gerichte Node-rooktest met gesimuleerde audio geslaagd (alle 22 zenders, volgorde, URL, loop, volume, ducking, dempen, pauze, wisselen en terugloop). Vitest-regressietests bijgewerkt; volledige Vitest-suite, productiebuild en daadwerkelijke browserweergave niet lokaal uitgevoerd. GitHub Actions voert de volledige controles uit. Gebruiksrechten van de muziek zijn niet onafhankelijk geverifieerd.
