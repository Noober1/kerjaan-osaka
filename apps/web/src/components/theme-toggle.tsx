"use client";

import { useEffect, useState } from "react";

const OPTIONS = [["dark", "Gelap"], ["light", "Terang"], ["system", "Sistem"]] as const;
type Theme = (typeof OPTIONS)[number][0];

function apply(t: Theme) {
  const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("dark");
  useEffect(() => {
    const saved = localStorage.getItem("theme");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage only readable after mount
    if (saved === "light" || saved === "system") setTheme(saved);
  }, []);
  useEffect(() => {
    if (theme !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const on = () => apply("system");
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [theme]);

  return (
    <div role="group" aria-label="Tema" className="inline-flex rounded-md border p-0.5 text-xs">
      {OPTIONS.map(([v, label]) => (
        <button
          key={v}
          type="button"
          aria-pressed={theme === v}
          onClick={() => { setTheme(v); localStorage.setItem("theme", v); apply(v); }}
          className="rounded px-2 py-1 text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground"
        >
          {label}
        </button>
      ))}
    </div>
  );
}
