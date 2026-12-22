# Patch 6.14.2f – Vluchten presentatie en audio

- Winkelintroductie compacter geschaald en boven de weg gehouden.
- Intro-objecten bewegen mee met de wereld; omstanders gebruiken een afwijkende parallaxfactor.
- Politieauto's zijn verder achter de fietser geplaatst; de derde auto wordt als voorgrondlaag getekend.
- Helikopterpositie iets verhoogd.
- Rood/blauwe schermrandgloed versterkt.
- Sirene-aansturing gebruikt de achtervolgingsintensiteit zodra minstens één ster actief is; niet uitsluitend de nabijheidswaarde die bij grotere voorsprong nul kan zijn.
- BUSTED-tekst gecentreerd en aanvullende tekst verwijderd.
- Knop VERDER toegevoegd; bestaande game-handler gebruikt `bekijk-resultaat` om pas na gebruikersactie het resultaat vrij te geven.

Controleer na GitHub Actions de sirene op een echt apparaat: browserautoplaybeleid kan audio stilhouden tot een expliciete gebruikersinteractie.
