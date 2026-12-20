import type { Metadata } from "next";
import { GlobeExperience } from "@/components/globe/GlobeExperience";
import { requirePageSession } from "@/lib/auth";
import { listPeople, listPins } from "@/lib/data";

export const metadata: Metadata = { title: "Globe" };

export default async function GlobePage({ searchParams }: PageProps<"/globe">) {
  const session = await requirePageSession();
  const { person } = await searchParams;
  const [people, pins] = await Promise.all([listPeople(), listPins()]);
  // ?person= takes a panel id, or (for old links) a name such as "dad".
  const wanted = typeof person === "string" ? person.toLowerCase() : "";
  const initial = people.find((p) => p.id === wanted) ?? people.find((p) => p.name.toLowerCase() === wanted) ?? people[0];
  return (
    <GlobeExperience
      initialPeople={people}
      initialPins={pins}
      initialPersonId={initial?.id ?? null}
      isEditor={session.role === "editor"}
    />
  );
}
