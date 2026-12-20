/**
 * The globe's panels are people the editor adds, renames, recolors and removes.
 * Each picks a color from this palette. Every color has:
 *   main  – pins, lines, areas, highlights
 *   solid – behind white text (at least 3:1 for large text)
 *   tint  – soft backgrounds
 *   ink   – small colored text (at least 4.5:1 on tint, paper and cream)
 */
export const PALETTE = {
  red: { colorName: "Red", main: "#E5484D", solid: "#E5484D", tint: "#FFE5E5", ink: "#B4232A" },
  orange: { colorName: "Orange", main: "#F76B15", solid: "#E8610F", tint: "#FFEBD9", ink: "#A84A0A" },
  blue: { colorName: "Blue", main: "#3E63DD", solid: "#3E63DD", tint: "#E1E9FF", ink: "#2C4BB8" },
  green: { colorName: "Green", main: "#30A46C", solid: "#218358", tint: "#DDF3E4", ink: "#18794E" },
  teal: { colorName: "Teal", main: "#12A594", solid: "#0D8575", tint: "#D9F5EF", ink: "#067062" },
  purple: { colorName: "Purple", main: "#8E4EC6", solid: "#8E4EC6", tint: "#F3E7FC", ink: "#6F3AA5" },
  pink: { colorName: "Pink", main: "#D6409F", solid: "#CB3592", tint: "#FCE5F3", ink: "#A8207A" },
  brown: { colorName: "Brown", main: "#AD7F58", solid: "#8F6440", tint: "#F6EDE4", ink: "#7A5232" },
  slate: { colorName: "Slate", main: "#6E7FA0", solid: "#5A6B8C", tint: "#E8ECF4", ink: "#44536F" },
} as const;

export type ColorKey = keyof typeof PALETTE;
export const COLOR_KEYS = Object.keys(PALETTE) as ColorKey[];

export function isColorKey(v: unknown): v is ColorKey {
  return typeof v === "string" && v in PALETTE;
}

export type PersonDTO = { id: string; name: string; color: ColorKey; position: number };

/** "Mom’s", "James’", and "My" for a panel called "Me". */
export function possessiveOf(name: string) {
  const n = name.trim();
  if (n.toLowerCase() === "me") return "My";
  return /s$/i.test(n) ? `${n}’` : `${n}’s`;
}

export type PersonInfo = (typeof PALETTE)[ColorKey] & {
  label: string;
  possessive: string;
  storyTitle: string;
  closing: string;
};

export function personInfo(p: Pick<PersonDTO, "name" | "color">): PersonInfo {
  const c = PALETTE[p.color] ?? PALETTE.blue;
  const possessive = possessiveOf(p.name);
  return {
    ...c,
    label: p.name,
    possessive,
    storyTitle: `${possessive} Journey`,
    closing: `That’s ${possessive === "My" ? "my" : possessive} journey so far.`,
  };
}

/** CSS custom properties that recolor a page section in one palette color. */
export function colorVars(color: ColorKey): React.CSSProperties {
  const c = PALETTE[color] ?? PALETTE.blue;
  return {
    ["--accent" as string]: c.main,
    ["--accent-solid" as string]: c.solid,
    ["--accent-tint" as string]: c.tint,
    ["--accent-ink" as string]: c.ink,
  };
}

/** A color for a new panel: the first one no other panel uses yet. */
export function nextFreeColor(people: Pick<PersonDTO, "color">[]): ColorKey {
  const used = new Set(people.map((p) => p.color));
  return COLOR_KEYS.find((k) => !used.has(k)) ?? COLOR_KEYS[people.length % COLOR_KEYS.length];
}

export const MAX_PEOPLE = 9;
