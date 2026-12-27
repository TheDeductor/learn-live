import { ICONS, SAME, type IconName } from "./icons";
import PICTURES from "./pictures.json";
import type { SketchPath } from "./scene";

/** Server only: the picture file is large. Client code can import lib/icons.ts instead. */

type Color = SketchPath["color"];

/** Everyday words for pictures whose OpenMoji name is different. */
const PICTURE_NAMES: Record<string, string> = {
  hen: "chicken", chick: "baby chick", cat: "cat", crow: "black bird", corn: "ear of corn", maize: "ear of corn",
  bee: "honeybee", ladybird: "lady beetle", crocodile: "crocodile", dinosaur: "t rex", whale: "orca", buffalo: "water buffalo",
  bacteria: "microbe", bacterium: "microbe", virus: "microbe", germ: "microbe", intestine: "large intestine",
  "human brain": "brain", muscle: "flexed biceps", blood: "drop of blood", teeth: "tooth", skeleton: "bone",
  "wind turbine": "wind energy", windmill: "wind energy", "solar panel": "solar cell", lightning: "high voltage",
  snow: "snowflake", ice: "iceberg", storm: "cloud with lightning and rain", planet: "ringed planet", rainbow: "rainbow",
  computer: "desktop computer", laptop: "desktop computer", phone: "mobile phone", tv: "television", book: "open book",
  truck: "delivery truck", lorry: "delivery truck", bike: "bicycle", boat: "sailboat", aeroplane: "airplane", plane: "airplane",
  rickshaw: "auto rickshaw", "cricket bat": "cricket game", cricket: "cricket game", "satellite dish": "satellite antenna",
  rice: "cooked rice", milk: "glass of milk", honey: "honey pot", chilli: "hot pepper", brinjal: "eggplant", capsicum: "bell pepper",
  family: "person", city: "houses", town: "houses", village: "hut", monitor: "desktop computer", screen: "desktop computer",
  football: "ball", dice: "cube", paper: "page facing up", vote: "ballot box with ballot", voting: "ballot box with ballot", "ballot box": "ballot box with ballot",
  "price tag": "label", light: "flashlight", torch: "flashlight", glass: "glass of milk", plants: "potted plant", planets: "ringed planet",
  banana: "banana", grape: "grapes", peanut: "peanuts", spinach: "leafy green", mushroom: "champignon brown", stone: "rock",
  saw: "carpentry saw", scale: "balance scale", balance: "balance scale", ruler: "triangular ruler", bin: "wastebasket",
  shop: "convenience store", market: "convenience store", building: "office building", "power plant": "nuclear power plant",
  money: "money bag", plug: "electric plug", fuel: "fuel pump", petrol: "fuel pump", pollution: "exhaust gases factory",
  leaf: "leaf fluttering in wind", pond: "water wave", wave: "water wave", "polar ice": "iceberg", tap: "bucket",
};

/** Imported line art (see scripts/build-pictures.mts). */
function pictureFor(name: string): SketchPath[] | null {
  if (!Object.hasOwn(PICTURES, name)) return null;
  const shapes = (PICTURES as unknown as Record<string, ["line" | "tint" | "solid", Color, string][]>)[name];
  return shapes.map(([kind, color, d]) => ({ d, color, marker: kind === "line" ? "fine" : kind, fill: false }));
}

/** Finds the picture for an English noun. Returns null when there is no true match. */
export function iconFor(name: unknown): SketchPath[] | null {
  if (typeof name !== "string") return null;
  const word = name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/^(a|an|the) /, "");
  for (const w of [word, word.replace(/s$/, ""), word.replace(/es$/, ""), `${word}s`]) {
    if (Object.hasOwn(ICONS, w)) return ICONS[w as IconName];
    if (Object.hasOwn(SAME, w)) return ICONS[SAME[w]];
    const picture = pictureFor(Object.hasOwn(PICTURE_NAMES, w) ? PICTURE_NAMES[w] : w);
    if (picture) return picture;
  }
  return null;
}

/** Pictures a school lesson has no use for, or whose name would mislead. */
const NOT_FOR_LESSONS = /arduino|raspberry|ibeacon|qr code|barcode|videocassette|floppy|optical|dvd|fax|pager|tokyo|japanese|statue of|mount fuji|banknote|chart increasing with yen|hamsa|nazar|phoenix|dragon|unicorn|biting lip|oncoming|open mailbox|closed mailbox|waffle|pretzel|burrito|bagel|fondue|hot dog|stuffed|bacon|curling|lacrosse|softball|rugby|american|ice hockey|guide dog|service dog|front facing|black cat|with slash|with arrow|muted|speaker (low|medium)|spouting|postal|postbox|post office|martial|maracas|banjo|saxophone|trackball|wireframes|sled|dodo|moose|skunk|badger|beluga|macaw|llama|trolleybus|suspension|tram|monorail|metro$|light rail|meat|poultry|joint pain|knee pain|backache|headache|eye pain|toilet|plunger|clapper|videocam|movie camera|film|goal net|flag in hole|shamrock|red paper|rolled up|lotion|geiger|ct scan|patient|bandage|saline|stretcher|mechanical/;

/** Names the model may ask for. Without the list it can only guess what the library holds. */
export const PICTURE_LIST = [...new Set([...Object.keys(ICONS), ...Object.keys(PICTURES).filter((k) => !NOT_FOR_LESSONS.test(k))])].sort().join(", ");
