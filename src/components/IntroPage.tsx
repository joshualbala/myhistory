"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client/api";
import type { SiteSettingsDTO } from "@/lib/types";
import { useToast } from "./providers/Toast";
import { Button } from "./ui/Button";
import { BookIcon, GlobeIcon, PencilIcon } from "./ui/Icons";
import { Sheet } from "./ui/Sheet";

/** "Mom, Dad and Me" */
function listNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function IntroPage({
  settings,
  isEditor,
  peopleNames,
}: {
  settings: SiteSettingsDTO;
  isEditor: boolean;
  peopleNames: string[];
}) {
  const [editing, setEditing] = useState(false);

  return (
    <main className="relative flex h-full flex-col items-center justify-center overflow-y-auto px-6 pb-16">
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 200, damping: 22 }}
        className="relative max-w-3xl text-center"
      >
        <h1 className="font-hand text-7xl leading-none">{settings.siteTitle}</h1>
        <p className="mx-auto mt-6 max-w-2xl whitespace-pre-line text-lg leading-relaxed text-ink-soft">
          {settings.introText}
        </p>

        <div className="mt-10 flex flex-wrap justify-center gap-6">
          <BigLink href="/globe" label="Globe" hint={peopleNames.length && peopleNames.length <= 4 ? `Follow ${listNames(peopleNames)} around the world` : "Follow our family around the world"} color="bg-me" icon={<GlobeIcon size={30} />} />
          {(settings.diaryVisible || isEditor) && (
            <BigLink
              href="/diary"
              label="Diary"
              hint={settings.diaryVisible ? "Read what I wrote" : "Hidden from visitors"}
              color="bg-mom"
              icon={<BookIcon size={30} />}
            />
          )}
        </div>

        {isEditor && (
          <Button size="sm" className="mt-8" onClick={() => setEditing(true)}>
            <PencilIcon size={16} /> Edit intro
          </Button>
        )}
      </motion.section>

      {isEditor && <IntroEditor open={editing} onClose={() => setEditing(false)} settings={settings} />}
    </main>
  );
}

function BigLink({ href, label, hint, color, icon }: { href: string; label: string; hint: string; color: string; icon: React.ReactNode }) {
  return (
    <motion.div whileHover={{ y: -4, rotate: -1 }} whileTap={{ scale: 0.97 }} className="flex">
      <Link
        href={href}
        className="paper flex w-64 flex-col items-center gap-2 rounded-sticker px-6 py-7 text-center shadow-sticker"
      >
        <span aria-hidden className={`grid h-16 w-16 place-items-center rounded-full text-white ${color}`}>
          {icon}
        </span>
        <span className="text-2xl font-extrabold">{label}</span>
        <span className="text-sm text-ink-soft">{hint}</span>
      </Link>
    </motion.div>
  );
}

function IntroEditor({ open, onClose, settings }: { open: boolean; onClose: () => void; settings: SiteSettingsDTO }) {
  const router = useRouter();
  const toast = useToast();
  const [title, setTitle] = useState(settings.siteTitle);
  const [intro, setIntro] = useState(settings.introText);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError("Title is required");
    setBusy(true);
    try {
      await api("/api/settings", { method: "PUT", json: { siteTitle: title, introText: intro } });
      toast.success("Intro saved");
      onClose();
      router.refresh();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Edit intro">
      <form onSubmit={save} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 font-bold">
          Site title
          <input
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setError("");
            }}
            className="rounded-2xl border-2 border-line bg-white px-4 py-2.5 font-normal"
            aria-invalid={Boolean(error)}
          />
          {error && <span className="text-sm text-mom-ink">{error}</span>}
        </label>
        <label className="flex flex-col gap-1 font-bold">
          Intro paragraph
          <textarea
            value={intro}
            onChange={(e) => setIntro(e.target.value)}
            rows={10}
            className="rounded-2xl border-2 border-line bg-white px-4 py-2.5 font-normal leading-relaxed"
          />
        </label>
        <div className="flex justify-end gap-3">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
