import { IntroPage } from "@/components/IntroPage";
import { requirePageSession } from "@/lib/auth";
import { getSettings } from "@/lib/data";

export default async function Home() {
  const session = await requirePageSession();
  const settings = await getSettings();
  return <IntroPage settings={settings} isEditor={session.role === "editor"} />;
}
