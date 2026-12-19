export const PEOPLE = ["mom", "dad", "me"] as const;
export type Person = (typeof PEOPLE)[number];

export const PERSON_INFO: Record<
  Person,
  { label: string; main: string; solid: string; tint: string; ink: string; storyTitle: string; possessive: string; closing: string }
> = {
  mom: { label: "Mom", main: "#E5484D", solid: "#E5484D", tint: "#FFE5E5", ink: "#B4232A", storyTitle: "Mom’s Journey", possessive: "Mom’s", closing: "That’s Mom’s journey so far." },
  dad: { label: "Dad", main: "#F76B15", solid: "#E8610F", tint: "#FFEBD9", ink: "#A84A0A", storyTitle: "Dad’s Journey", possessive: "Dad’s", closing: "That’s Dad’s journey so far." },
  me: { label: "Me", main: "#3E63DD", solid: "#3E63DD", tint: "#E1E9FF", ink: "#2C4BB8", storyTitle: "My Journey", possessive: "My", closing: "That’s my journey so far." },
};

export function isPerson(v: unknown): v is Person {
  return typeof v === "string" && (PEOPLE as readonly string[]).includes(v);
}

/** CSS custom properties that recolor a page section for one person. */
export function personVars(p: Person): React.CSSProperties {
  const info = PERSON_INFO[p];
  return {
    ["--accent" as string]: info.main,
    ["--accent-solid" as string]: info.solid,
    ["--accent-tint" as string]: info.tint,
    ["--accent-ink" as string]: info.ink,
  };
}
