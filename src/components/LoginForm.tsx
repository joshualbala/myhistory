"use client";

import { motion, useAnimationControls } from "framer-motion";
import { useEffect, useRef, useState } from "react";

export function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const controls = useAnimationControls();
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    controls.start({ opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 260, damping: 24 } });
  }, [controls]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (res.ok) {
        // Full load so the server renders the signed-in layout with the new cookie.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = "/";
        return;
      }
      setError("Wrong password");
      setPassword("");
      passwordRef.current?.focus();
      controls.start({ x: [0, -10, 10, -6, 6, 0], transition: { duration: 0.35 } });
    } catch {
      setError("Wrong password");
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.form
      onSubmit={submit}
      initial={{ opacity: 0, y: 20, scale: 0.97 }}
      animate={controls}
      className="paper relative w-full max-w-sm rounded-sticker p-8 shadow-sticker"
    >
      <div aria-hidden className="mb-2 flex justify-center gap-2 text-3xl">
        <span className="h-4 w-4 rounded-full bg-mom" />
        <span className="h-4 w-4 rounded-full bg-dad" />
        <span className="h-4 w-4 rounded-full bg-me" />
      </div>
      <h1 className="text-center font-hand text-5xl leading-tight">Welcome!</h1>
      <p className="mb-6 text-center text-ink-soft">Enter the password to see our story.</p>

      <label htmlFor="username" className="mb-1 block text-sm font-bold">
        Username <span className="font-semibold text-ink-soft">(only for the editor)</span>
      </label>
      <input
        id="username"
        name="username"
        autoComplete="username"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        className="mb-4 w-full rounded-2xl border-2 border-line bg-white px-4 py-3 outline-none focus:border-me"
        placeholder="Leave blank if you are visiting"
      />

      <label htmlFor="password" className="mb-1 block text-sm font-bold">
        Password
      </label>
      <input
        ref={passwordRef}
        id="password"
        name="password"
        type="password"
        required
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "login-error" : undefined}
        className="w-full rounded-2xl border-2 border-line bg-white px-4 py-3 outline-none focus:border-me"
      />
      <p id="login-error" role="alert" className="mt-2 min-h-6 text-sm font-bold text-mom-ink">
        {error}
      </p>

      <button
        type="submit"
        disabled={busy}
        className="mt-2 w-full rounded-full bg-me px-5 py-3 text-lg font-extrabold text-white shadow-soft transition hover:brightness-105 active:scale-95 disabled:opacity-60"
      >
        {busy ? "Checking…" : "Come in"}
      </button>
    </motion.form>
  );
}
