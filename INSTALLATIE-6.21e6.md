# 6.21e6 / 2.0.0-beta.40
Installeer over 6.21e4/e5 (beta.39), commit naar main. Geen SQL of assets gewijzigd.
Spelregels openen een apart routerscherm; Terug behoudt het voorgaande scherm.
FTP en solo-kluizen hebben nu een expliciete startpagina voordat de trainer wordt aangestuurd.
In de multiplayerlobby is de knop beschikbaar voordat je gereed meldt, om lezen tijdens een automatische wedstrijdstart te voorkomen.
Reviewstudio: importeer je eerdere JSON, bewerk Spelregelteksten, exporteer alles als JSON voor archief. Download game-rules-data.ts om de teksten daadwerkelijk in src/ui/game-rules-data.ts te vervangen en commit opnieuw.
Validatie: losse TypeScript-controle van de nieuwe regelsmodule en JavaScript-syntax van Reviewstudio; volledige npm-installatie geblokkeerd door ontbrekende cachedependency. Volledige CI, browser- en fysieke tests nog nodig.
