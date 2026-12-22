# GTBVI 6.14.2b – Winkelintro Vluchten

## Doel

Voeg aan het begin van Vluchten een korte, tijdelijke openingsscène toe met de aangeleverde winkel, omstanders en losse winkelobjecten. De bestaande spelwereld en achtervolgingslogica blijven intact.

## Gedrag

- De winkelintro is zichtbaar vanaf de start.
- De compositie blijft de eerste 3 seconden op zijn plaats.
- Vanaf 3 seconden schuift de volledige compositie in 4,5 seconden naar links uit beeld.
- De vluchter wordt vanaf 3 seconden getekend.
- Na 7,5 seconden worden de winkelassets niet meer getekend.
- De intro gebruikt dezelfde bestaande 720x440-rendercoördinaten als Vluchten.

## Assets

Alle assets zijn gebaseerd op de door de gebruiker aangeleverde WebP-afbeeldingen en zijn bijgesneden op hun transparante alpha-bounding-box:

- `escape-shop-building.webp`
- `escape-shop-loot.webp`
- `escape-shop-woman.webp`
- `escape-shop-shopkeeper.webp`
- `escape-shop-witness.webp`
- `escape-shop-caller.webp`

De winkelier die oorspronkelijk naar rechts wees, wordt bij het tekenen horizontaal gespiegeld (`left=true`). De overige personen worden niet gespiegeld.

## Scope

- Geen nieuwe gegenereerde frames of animaties.
- Geen wijzigingen aan Sprint 8.
- Geen wijzigingen aan de bestaande Vluchten-modelregels, trainerbesturing of achtervolgingsberekening.
- De intro is uitsluitend een visuele laag in de renderfunctie.

## Tests

`tests/vluchten/render.test.ts` bevat controles voor:
- aanwezigheid en volgorde van de losse intro-assets;
- spiegeling van uitsluitend de winkelier;
- het niet tekenen van de vluchter vóór de vertrekfase;
- het uitschuiven en verdwijnen van de winkelintro;
- het tonen van de vluchter nadat de intro vertrekt.

De volledige GitHub Actions-suite, TypeScript-controle en productiebuild moeten na upload worden uitgevoerd. Deze zijn in de lokale werkomgeving niet uitgevoerd.
