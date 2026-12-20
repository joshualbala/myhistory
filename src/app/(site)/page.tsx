import { IntroPage } from "@/components/IntroPage";
import { requirePageSession } from "@/lib/auth";
import { getSettings, listPeople } from "@/lib/data";

export default async function Home() {
  const session = await requirePageSession();
  const [settings, people] = await Promise.all([getSettings(), listPeople()]);
  return <IntroPage settings={settings} isEditor={session.role === "editor"} peopleNames={people.map((p) => p.name)} />;
}
