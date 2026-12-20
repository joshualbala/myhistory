"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MuteButton } from "./providers/Sound";
import type { Role } from "@/lib/session";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/globe", label: "Globe" },
  { href: "/diary", label: "Diary" },
];

export function Header({ role, siteTitle, diaryVisible }: { role: Role; siteTitle: string; diaryVisible: boolean }) {
  const pathname = usePathname();
  // A switched-off diary disappears for the teacher; the editor still sees it, marked hidden.
  const nav = NAV.filter((n) => n.href !== "/diary" || diaryVisible || role === "editor");
  return (
    <header className="relative z-30 flex h-16 shrink-0 items-center justify-between gap-4 px-6">
      <Link href="/" className="flex min-w-0 items-center gap-2 font-hand text-3xl leading-none">
        <span aria-hidden className="flex gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-mom" />
          <span className="h-2.5 w-2.5 rounded-full bg-dad" />
          <span className="h-2.5 w-2.5 rounded-full bg-me" />
        </span>
        <span className="truncate">{siteTitle}</span>
      </Link>

      <nav aria-label="Main" className="flex items-center gap-1 rounded-full bg-paper p-1 shadow-soft">
        {nav.map((n) => {
          const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active ? "page" : undefined}
              className={`rounded-full px-4 py-1.5 text-sm font-extrabold transition ${
                active ? "bg-ink text-cream" : "text-ink hover:bg-ink/5"
              }`}
            >
              {n.label}
              {n.href === "/diary" && !diaryVisible && <span className="ml-1 text-[11px] font-bold opacity-70">(hidden)</span>}
            </Link>
          );
        })}
      </nav>

      <div className="flex items-center gap-2">
        <span className="hidden rounded-full bg-paper px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-ink-soft shadow-soft lg:inline">
          {role === "editor" ? "Editor" : "Viewing"}
        </span>
        <MuteButton />
        <form action="/api/auth/logout" method="post">
          <button
            type="submit"
            className="rounded-full bg-paper px-4 py-2 text-sm font-extrabold shadow-soft transition hover:bg-white active:scale-95"
          >
            Log out
          </button>
        </form>
      </div>
    </header>
  );
}
