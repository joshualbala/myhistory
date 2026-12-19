import type { Metadata } from "next";
import { GlobeExperience } from "@/components/globe/GlobeExperience";
import { requirePageSession } from "@/lib/auth";
import { listPins } from "@/lib/data";
import { isPerson } from "@/lib/people";

export const metadata: Metadata = { title: "Globe" };

export default async function GlobePage({ searchParams }: PageProps<"/globe">) {
  const session = await requirePageSession();
  const { person } = await searchParams;
  const initialPerson = isPerson(person) ? person : "me";
  const pins = await listPins();
  return <GlobeExperience initialPins={pins} initialPerson={initialPerson} isEditor={session.role === "editor"} />;
}
