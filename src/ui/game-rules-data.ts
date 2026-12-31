export const gameRules: Record<string, {title:string; text:string}> = {
  "vluchten": {
    "title": "Vluchten",
    "text": "Doel: blijf uit handen van de politie. Kies 5, 10, 15 of 20 minuten of Survival. Na 30 seconden begint de achtervolging. De warming-up telt niet mee: 5 minuten betekent 5:30 totaal vóór het eindbeeld.\n\nMoeilijkheid: rustig verlaagt de politiesnelheid met 3 km/u, uitdagend verhoogt deze met 3 km/u. Sterren verhogen de druk; in Survival loopt de snelheid verder op.\n\nScore: per seconde (2 + 8 × vermogen/FTP) × (1 + 0,1 × sterren).\n\nPower-ups: energie groeit met vermogen/FTP per seconde, maximaal 100. Een hulpmiddel kost 50 energie. Adrenaline geeft 15% extra snelheid; rookbom vertraagt politie met 5 km/u en pauzeert sterrenopbouw. Beide duren 15 seconden in solo. Politie kan sirene en wegversperring inzetten. SIM kan ook de weerstand wijzigen.\n\nSterren 1–6: Unit 6-7, DS Fiets, Unit 911, Unit 112, HELL-01 en Bearcat. Radioteksten reageren op afstand, vermogen, cadans en gebeurtenissen. Kies uit acht straatomgevingen.\n\nBij BUSTED blijft het eindbeeld staan. Na 5,2 s kies je BEKIJK RESULTAAT. Burgerverkeer rijdt met verdubbelde eigen voertuigsnelheid."
  },
  "vluchten-online": {
    "title": "Vluchten – multiplayer",
    "text": "Doel: één vluchter en één politieagent. De host kiest rol, Classic of Arcade en 5, 10, 15 of 20 minuten. Na 30 s warming-up en 7 s countdown start je met 70 m voorsprong. Politie wint bij inhalen; vluchter wint bij het verstrijken van de tijd.\n\nBalans: virtuele snelheid is gebaseerd op vermogen gedeeld door persoonlijke FTP. Geen sterren of puntentelling die de winnaar bepaalt.\n\nArcade: fiets 10 s achtereen op minstens 110% FTP om een power-up te verdienen. Maximaal één bewaren; minimaal 60 s tussen verdienen. Activeer zelf; effecten stapelen niet. Alle effecten duren 5 s. Adrenaline: eigen snelheid +10%; rookbom: politie −10%; sirene: politie +10%; wegversperring: vluchter −10%. Geen fysieke weerstandswijziging.\n\nDe ingehaalde vluchter ziet BUSTED en kan na 5,2 s BEKIJK RESULTAAT kiezen. De uitslag staat al vast; de cooling-down en revancheprocedure voor de tegenstander blijven onafhankelijk."
  },
  "sprint8": {
    "title": "Sprint 8",
    "text": "Rijd acht sprints van 30 seconden tegen individuele rivalen. Wie de grootste spelafstand aflegt, wint de sprint.\n\nTussen de sprints krijg je 90 seconden herstel. Warming-up en cooling-down duren elk 150 seconden.\n\nDe winnaar ontvangt het volledige prijzengeld. Ook bij verlies kun je een deel verdienen; bij 20% achterstand niets. Bij gelijkspel ontvangen beide 80% als afstand is afgelegd."
  },
  "sprint8-online": {
    "title": "Sprint 8 – multiplayer",
    "text": "Maak een kamer aan of neem deel met een kamercode. Beide spelers verbinden hun trainer en melden zich gereed.\n\nNeem het in acht sprints tegen elkaar op. De grootste spelafstand bepaalt de winnaar van een sprint."
  },
  "ftp-test": {
    "title": "Most Wanted FTP Survival",
    "text": "Doel: bepaal je FTP met een oplopende ERG-test. Warming-up 5 minuten; daarna 100 W, elke minuut 20 W erbij. De ramp loopt op tot maximaal 800 W (36 stappen).\n\nStopcriterium: na de eerste 5 s van elke stap stopt de ramp bij 10 s onder 90% doelvermogen (3 s gemiddelde), of bij 5 s onder 90% doelvermogen én onder 60 rpm. Na 5 s eindbeeld volgt maximaal 3 minuten cooling-down op laag vermogen. Je kunt na 5,2 s ook direct BEKIJK RESULTAAT kiezen. Fiets daarna zo nodig rustig uit.\n\nResultaat: FTP is 75% van de laatst volledig voltooide stap, afgerond op hele watts. Een ongeldige FTP buiten 50–600 W wordt niet opgeslagen als geldig resultaat. Sterren zijn visueel; er zijn geen power-ups."
  },
  "vault-power": {
    "title": "Open de Kluis – Vermogen",
    "text": "Fiets in SIM binnen de vermogenszone om de kluis te openen en buit te verdienen. Schakel virtueel om de weerstand aan te passen.\n\nNa 30 seconden warming-up volgt de countdown. Na iedere kluis krijg je 30 seconden herstel en kies je de volgende moeilijkheid. Er is geen totaal tijdslimiet.\n\nTe hoog gemiddeld vermogen: alarm 1 na 2 seconden (−5 s), alarm 2 na nog 5 seconden (−10 s), alarm 3 na nog 5 seconden (kluis sluit). Onder de bovengrens stopt de opbouw. Te laag vermogen vermindert inkomsten en kan de kluis sluiten, zonder alarm. Verdiende buit blijft behouden."
  },
  "vault-cadence": {
    "title": "Open de Kluis – Cadans",
    "text": "Kraak de cadanscode door de gevraagde RPM binnen de tolerantie vast te houden. De trainer gebruikt ERG.\n\nNa 30 seconden warming-up volgt de countdown. Na iedere kluis krijg je 30 seconden herstel en kies je de volgende moeilijkheid. Er is geen totaal tijdslimiet.\n\nEen verkeerde cadans vermindert voortgang en inkomsten. Er zijn geen actieve alarmen. Verdiende buit blijft behouden."
  },
  "vault-combination": {
    "title": "Open de Kluis – Combinatie",
    "text": "Fiets in SIM binnen de vermogenszone én kraak de cadanscode. De code begrenst hoe ver de deur kan openen.\n\nNa 30 seconden warming-up volgt de countdown. Na iedere kluis krijg je 30 seconden herstel en kies je de volgende moeilijkheid. Er is geen totaal tijdslimiet.\n\nAlleen te hoog vermogen veroorzaakt alarmen: na 2 seconden −5 s, na nog 5 seconden −10 s, na nog 5 seconden sluit de kluis. Onder de bovengrens stopt de opbouw. Verdiende buit blijft behouden."
  },
  "vault-coop": {
    "title": "Open de Kluis – Co-op",
    "text": "Kraak samen één kluis. De host kiest vermogen (SIM) of cadans (ERG); de andere speler krijgt de andere rol.\n\nWerk samen aan de vermogenszone en cadanscode. Tijd, alarmen en buit zijn gezamenlijk; de buit wordt 50/50 verdeeld.\n\nKies tijdens herstel allebei dezelfde volgende moeilijkheid. Bij verschillende keuzes blijft het huidige niveau gehandhaafd."
  },
  "vault-versus": {
    "title": "Open de Kluis – 1v1",
    "text": "Kraker tegen bewaker: beide spelers fietsen in SIM. Vermogen wordt vergeleken als percentage van persoonlijke FTP. De kluis begint halfopen.\n\nTwee rondes van 90 seconden met rolwisseling, 30 seconden warming-up, 7 seconden countdown, 30 seconden herstel en 30 seconden cooling-down. Totale duur 4:37.\n\nSamen verdienen jullie $100 per seconde, verdeeld naar deuropening. De hoogste totale buit wint. Geen cadanscodes of alarmstraffen."
  },
  "route": {
    "title": "Eigen Route",
    "text": "Kies een route of importeer een GPX- of JSON-bestand. Maak eigen profielen in GTBVI Studio. Rijd in SIM; de helling volgt het hoogteprofiel.\n\nDe rit eindigt bij de finish. Geen punten of power-ups. De routeafstand en ritstatistieken vormen het resultaat."
  },
  "free-ride": {
    "title": "Free Ride",
    "text": "Fiets vrij zonder vast parcours. Deze module is momenteel niet zichtbaar in het productiemenu."
  },
  "training-creator": {
    "title": "Trainingen",
    "text": "Kies Train with the Rivals of een opgeslagen training. Maak en wijzig eigen trainingen in GTBVI Studio. ERG stelt het doelvermogen in als percentage van je FTP (20–150%, maximaal 600 W). SIM stelt de helling in (−10 tot 15%).\n\nIn Studio kun je segmenten toevoegen, aanpassen en zelf warming-up en cooling-down kiezen. Elk segment duurt 10–3600 seconden, totaal maximaal vier uur.\n\nGeen punten of power-ups: de training eindigt wanneer alle segmenten zijn voltooid. Studio-trainingen worden automatisch geladen bij terugkeer naar de game; JSON-import en -export blijven mogelijk. Kies vlak voor de start een van acht trainingsomgevingen via de previewtegels. Kies Eigen uitzicht als je een eigen foto wilt gebruiken. Het huidige doel en de volgende twee segmenten zijn zichtbaar. Na voltooiing kun je het resultaat delen als TCX."
  },
  "achtervolging": {
    "title": "Achtervolging",
    "text": "Volg de verdachte in SIM zonder hem in te halen. Tijdrit: 5, 10 of 15 minuten; Survival: onbeperkt. Na 30 seconden warming-up begint de achtervolging. Easy: 10–40 m, 15 s waarschuwing; Normal: 10–30 m, 10 s; Hard: 15–25 m, 5 s. Terugkeer in de zone wist de waarschuwing. Bij verstreken waarschuwing verlies je. Survival vernauwt de zone en verhoogt het tempo. Na afloop 30 seconden cooling-down; bij verlies kun je deze eerder beëindigen. Geen power-ups.\n\nTegemoetkomend verkeer is uitsluitend visueel en rijdt op de verre weghelft, met verdubbelde eigen voertuigsnelheid. In Philips Stadion, AZ Stadion, het Colosseum en Wielerbaan Roubaix is er geen burgerverkeer op de baan. Dialoog reageert ook op cadans en vermogen.\n\nBij BUSTED verschijnt na 5,2 s BEKIJK RESULTAAT. Het resultaat wordt pas na die keuze geopend, ook als je de cooling-down afmaakt."
  },
  "speed": {
    "title": "Speed",
    "text": "Blijf in SIM boven de minimumsnelheid. Tijdrit: 3, 5 of 10 minuten; Survival: onbeperkt. Warming-up 30 s, countdown 7 s, cooling-down maximaal 30 s bij verlies, 30 s bij winst. De beginsnelheid is 25 km/u bij FTP 200 W, geschaald met de derdemachtswortel van FTP/200 en factor Easy 0,85, Normal 1, Hard 1,1. Iedere minuut stijgt het doel met 0,5 / 0,75 / 1 km/u. Onder het doel loopt de waarschuwing op; erboven of gelijk herstelt deze seconde voor seconde. Bij 15 / 10 / 5 s waarschuwing verlies je (BUSTED). Er wordt geen geld verdiend. Survival-record: overlevingstijd. Geen power-ups.\n\nTegemoetkomend verkeer is uitsluitend visueel en rijdt op de verre weghelft, met verdubbelde eigen voertuigsnelheid. In Philips Stadion, AZ Stadion, het Colosseum en Wielerbaan Roubaix is er geen burgerverkeer op de baan. Dialoog reageert ook op cadans en vermogen.\n\nBij BUSTED verschijnt na 5,2 s BEKIJK RESULTAAT. Het resultaat wordt pas na die keuze geopend, ook als je de cooling-down afmaakt."
  }
};
