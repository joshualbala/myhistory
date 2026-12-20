import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DiaryExperience } from "@/components/diary/DiaryExperience";
import { requirePageSession } from "@/lib/auth";
import { getSettings, listDiary } from "@/lib/data";

export const metadata: Metadata = { title: "Diary" };

export default async function DiaryPage() {
  const session = await requirePageSession();
  const isEditor = session.role === "editor";
  const { diaryVisible } = await getSettings();
  // Switched off: the teacher goes back home; only the editor can open it.
  if (!diaryVisible && !isEditor) redirect("/");
  const entries = await listDiary();
  return (
    <DiaryExperience initialEntries={entries} coverTitle="My Diary" isEditor={isEditor} initialVisible={diaryVisible} />
  );
}
