import type { Metadata } from "next";
import { DiaryExperience } from "@/components/diary/DiaryExperience";
import { requirePageSession } from "@/lib/auth";
import { listDiary } from "@/lib/data";

export const metadata: Metadata = { title: "Diary" };

export default async function DiaryPage() {
  const session = await requirePageSession();
  const entries = await listDiary();
  return <DiaryExperience initialEntries={entries} coverTitle="My Diary" isEditor={session.role === "editor"} />;
}
