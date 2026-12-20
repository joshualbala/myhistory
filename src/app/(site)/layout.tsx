import { Header } from "@/components/Header";
import { requirePageSession } from "@/lib/auth";
import { getSettings } from "@/lib/data";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const session = await requirePageSession();
  const settings = await getSettings();
  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <Header role={session.role} siteTitle={settings.siteTitle} diaryVisible={settings.diaryVisible} />
      <div className="relative min-h-0 flex-1">{children}</div>
    </div>
  );
}
