// Fictional game characters. All lines describe game telemetry, not real police procedure.
export const policeNames = ["Unit 6-7", "DS Fiets", "Unit 911", "Unit 112", "HELL-01", "Bearcat"] as const;
export const policeArrival = [
  "Unit 6-7: Ik heb hem in beeld. Dit wordt een lange rit!",
  "DS Fiets: Aanwezig. Tempo geregistreerd.",
  "Unit 911: Sluit aan. Daar gaan we.",
  "Unit 112: Aanwezig. Iedereen op de hoogte.",
  "HELL-01: Boven de stad. Beeld ontvangen.",
  "Bearcat: Laatste ster, grootste wagen."
] as const;
export const policeLines = {
  "critical": [
    "Unit 6-7: Die meter loopt wel heel snel terug!",
    "DS Fiets: Afstand kritiek.",
    "Unit 911: Dat wordt een fotofinish.",
    "Unit 112: De marge is klein geworden.",
    "HELL-01: Bijna geen ruimte meer op de afstandsmeter.",
    "Bearcat: Dit wordt de laatste paar meter."
  ],
  "closing": [
    "Unit 6-7: Ik win meters terug!",
    "DS Fiets: Afstand daalt.",
    "Unit 911: De cijfers worden steeds kleiner.",
    "Unit 112: De voorsprong neemt af.",
    "HELL-01: Afstandstrend negatief.",
    "Bearcat: Meters teruggewonnen. Rustig aan."
  ],
  "opening": [
    "Unit 6-7: Zo, daar gaat zijn voorsprong!",
    "DS Fiets: Afstand stijgt.",
    "Unit 911: Hij trekt de meter weer open.",
    "Unit 112: De voorsprong groeit opnieuw.",
    "HELL-01: Afstandstrend positief.",
    "Bearcat: Die fiets heeft nog wat over."
  ],
  "powerUp": [
    "Unit 6-7: Hij zet er een tandje bij!",
    "DS Fiets: Vermogen stijgt.",
    "Unit 911: Meer watts op het scherm.",
    "Unit 112: Zijn inspanning neemt toe.",
    "HELL-01: Vermogenstrend omhoog.",
    "Bearcat: Die benen hebben een extra versnelling."
  ],
  "powerDown": [
    "Unit 6-7: De watts zakken wat terug.",
    "DS Fiets: Vermogen daalt.",
    "Unit 911: Zijn inspanning neemt af.",
    "Unit 112: Het vermogen is teruggelopen.",
    "HELL-01: Vermogenstrend omlaag.",
    "Bearcat: Het wattage wordt rustiger."
  ],
  "cadenceUp": [
    "Unit 6-7: De benen draaien sneller!",
    "DS Fiets: Cadans stijgt.",
    "Unit 911: Het trapritme gaat omhoog.",
    "Unit 112: Hij versnelt zijn trapbeweging.",
    "HELL-01: Cadans neemt toe.",
    "Bearcat: Nu komen de omwentelingen."
  ],
  "cadenceDown": [
    "Unit 6-7: Zijn benen draaien langzamer.",
    "DS Fiets: Cadans daalt.",
    "Unit 911: Het ritme zakt een beetje.",
    "Unit 112: De trapfrequentie neemt af.",
    "HELL-01: Cadans neemt af.",
    "Bearcat: Minder rondjes per minuut."
  ],
  "lowCadence": [
    "Unit 6-7: Dat is een zwaar ritme.",
    "DS Fiets: Cadans onder 70 rpm.",
    "Unit 911: Dat zijn trage omwentelingen.",
    "Unit 112: Het trapritme ligt laag.",
    "HELL-01: Lage trapfrequentie gemeten.",
    "Bearcat: De benen draaien op halve toeren."
  ],
  "highCadence": [
    "Unit 6-7: Wat een rappe benen!",
    "DS Fiets: Cadans boven 105 rpm.",
    "Unit 911: Hij draait flink door.",
    "Unit 112: Het trapritme ligt hoog.",
    "HELL-01: Hoge trapfrequentie gemeten.",
    "Bearcat: Dat is een behoorlijk toerental."
  ],
  "highPower": [
    "Unit 6-7: Hij rijdt stevig door!",
    "DS Fiets: Vermogen boven 90 procent FTP.",
    "Unit 911: Die watts zijn niet mis.",
    "Unit 112: Een stevige inspanning.",
    "HELL-01: Vermogen boven 90 procent FTP.",
    "Bearcat: Die benen werken hard."
  ],
  "lowPower": [
    "Unit 6-7: Het tempo van de inspanning zakt.",
    "DS Fiets: Vermogen onder 55 procent FTP.",
    "Unit 911: De wattmeter staat laag.",
    "Unit 112: Een rustige inspanning op dit moment.",
    "HELL-01: Lage vermogenswaarde.",
    "Bearcat: Even minder watts op het scherm."
  ],
  "steady": [
    "Unit 6-7: Nog altijd in beeld. Wat een rit!",
    "DS Fiets: Status onveranderd.",
    "Unit 911: De meter blijft ongeveer gelijk.",
    "Unit 112: De rit blijft doorgaan.",
    "HELL-01: Afstand vrijwel stabiel.",
    "Bearcat: Grote wagen, geduldig team."
  ],
  "energy": [
    "Spel: Power-up beschikbaar.",
    "Spel: Je energiemeter is klaar voor een hulpmiddel."
  ],
  "sirene": [
    "Centrale: De sirene is actief. De speldruk stijgt!"
  ],
  "wegversperring": [
    "Centrale: Let op, de virtuele wegversperring is actief!"
  ]
} as const;
export type PoliceSituation = keyof typeof policeLines;
export function policeLine(situation: PoliceSituation, stars: number, turn: number): string {
  const lines: readonly string[] = policeLines[situation];
  const active = ['energy','sirene','wegversperring'].includes(situation) ? lines.length : Math.max(1, Math.min(stars, lines.length));
  return lines[Math.abs(turn) % active]!;
}
