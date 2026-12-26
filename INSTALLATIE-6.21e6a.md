# 6.21e6a - 2.0.0-beta.41
Uitpakken over 6.21e6. Commit alle gewijzigde bestanden.
De FTP-test en Most Wanted FTP Survival zijn in deze broncode dezelfde module (`ftp-test`). De extra verplichte voorbereidingspagina is verwijderd. De spelregels blijven optioneel beschikbaar via een afzonderlijke knop bij de FTP-tegel in het hoofdmenu. Terug keert terug naar het hoofdmenu zonder de trainer te starten. De overige spelregelschermen en Reviewstudio blijven ongewijzigd.
De negen bestaande regressietests zijn niet gewijzigd; een extra integratietest controleert de optionele spelregels en directe start. Lokale npm ci --offline mislukt wegens ontbrekende xmlchars dependency. Voer npm ci, npm test en npm run build uit via GitHub Actions. Geen Supabase-wijzigingen.
