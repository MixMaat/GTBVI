import { policeNames } from '../shared/police-dialogue';
// Shared presentation profiles; existing text colours remain unchanged.
const emoji: Record<string, string> = {
  "Verteller": "🎙️",
  "jax": "🤓",
  "maya": "👩🏻",
  "rico": "💪",
  "luna": "😏",
  "axel": "😡",
  "sofia": "👩🏽",
  "kai": "🧐",
  "victor": "👨🏻",
  "dante": "😤",
  "Tegenstander": "🚴‍♂️",
  "Politie": "👮",
  "Spel": "📢"
};
export function dialogueEmoji(person: string): string { return emoji[person] ?? ""; }
const police = new Set(["Centrale: \"Melding overval supermarkt. Signalement bekend.\"", "\"Verdachte is op een wielrenfiets gesprongen en vertrokken in oostelijke richting.\"", "Eenheid 912 vertrekt naar de locatie.", "Eenheid 912: verdachte in zicht! Achtervolging inzetten!", "Centrale: \"Blijf de verdachte volgen. Eenheden houden de route vrij!\"", "Eenheid 912: Ik zit vlak achter je! Je komt er niet weg!", "Centrale: \"Helikopter is boven het gebied. Zoeklicht is ingeschakeld.\"", "Centrale: \"Verdachte vertraagt. Eenheid 912, maak snelheid!\"", "Centrale: \"Verdachte levert veel vermogen. Extra eenheid wordt opgeroepen.\"", "Een tweede politiefietser sluit aan.", "Een politieauto sluit aan.", "Er is een helikopter onderweg."]);
const narrator = new Set(["Je hebt net in Vice City een supermarkt overvallen.", "Met een tas vol geld spring je op je fiets!", "Zoek rustig je ritme. Je hebt een kleine voorsprong.", "De politie is onderweg. Houd je voorsprong in de gaten.", "Zoek je cadans: tussen 85 en 105 omwentelingen per minuut houd je tempo.", "De achtervolging is begonnen! Houd je voorsprong in de gaten!", "Je bent op de vlucht! De politie is nog niet onderweg.", "Goed ritme. Houd die cadans vast en blijf uit hun handen!", "De politie zet de sirenes aan en voert de druk op!", "Pas op! De politie zet een wegversperring op!", "De politie heeft je ingehaald.", "BUSTED!"]);
export function vluchtDialogue(text: string): string {
  if (!text || text === "BUSTED!" || text === "ESCAPED!") return text;
  const person = police.has(text) || policeNames.some(name => text.startsWith(name + ":")) || text.startsWith("Centrale:") || text.startsWith("Eenheid 912:") || text.startsWith("Politie-inzet verhoogd naar ") ? "Politie" : narrator.has(text) ? "Verteller" : "Spel";
  return `${dialogueEmoji(person)} ${text}`;
}
