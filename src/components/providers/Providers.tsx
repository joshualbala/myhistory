"use client";

import { MotionConfig } from "framer-motion";
import { SoundProvider } from "./Sound";
import { ToastProvider } from "./Toast";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <SoundProvider>
        <ToastProvider>{children}</ToastProvider>
      </SoundProvider>
    </MotionConfig>
  );
}
