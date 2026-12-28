import { OBJECTS, titleFor, type ObjectName } from "../examples";

/** Object names in Mongolian, and the form used in "a still life with ...". */
const NAMES: Record<ObjectName, [name: string, withIt: string]> = {
  Apple: ["Алим", "Алимтай"], Pear: ["Лийр", "Лийртэй"], Egg: ["Өндөг", "Өндөгтэй"], Lemon: ["Нимбэг", "Нимбэгтэй"],
  Ball: ["Бөмбөг", "Бөмбөгтэй"], Cube: ["Шоо", "Шоотой"], Book: ["Ном", "Номтой"], Mug: ["Аяга", "Аягатай"],
  Cup: ["Цайны аяга", "Цайны аягатай"], Bowl: ["Гүн таваг", "Гүн тавагтай"], Bottle: ["Лонх", "Лонхтой"], Vase: ["Ваар", "Ваартай"],
  Jar: ["Шилэн сав", "Шилэн савтай"], Candle: ["Лаа", "Лаатай"],
};
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Titles of example lessons: "Pear and mug" becomes "Лийр ба аяга". */
export const examples: Record<string, string> = Object.fromEntries(OBJECTS.flatMap((a) => [
  [titleFor([a]), NAMES[a][0]],
  [titleFor([a, a, a]), `${NAMES[a][1]} натюрморт`],
  ...OBJECTS.filter((b) => b !== a).map((b) => [titleFor([a, b]), `${NAMES[a][0]} ба ${low(NAMES[b][0])}`]),
]));
