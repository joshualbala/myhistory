import { forwardRef } from "react";

type Variant = "primary" | "soft" | "ghost" | "danger";

const styles: Record<Variant, string> = {
  primary: "bg-accent-ink text-white font-extrabold shadow-soft hover:brightness-105",
  soft: "bg-paper text-ink font-bold shadow-soft hover:bg-white",
  ghost: "bg-transparent text-ink font-bold hover:bg-ink/5",
  danger: "bg-mom-ink text-white font-bold shadow-soft hover:brightness-110",
};

export const Button = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }
>(function Button({ variant = "soft", size = "md", className = "", ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-full transition duration-150 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
        size === "sm" ? "px-3.5 py-1.5 text-sm" : "px-5 py-2.5"
      } ${styles[variant]} ${className}`}
    />
  );
});
