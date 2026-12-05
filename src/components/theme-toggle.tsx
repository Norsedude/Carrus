"use client";

import { Moon, Sun } from "lucide-react";
import { useState, useSyncExternalStore, useTransition } from "react";
import { setThemeAction } from "@/app/actions/preferences";

type Theme = "light" | "dark" | "system";

/** Resolves and applies a theme preference to <html> immediately. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.themePref = theme;
  root.dataset.theme = theme === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : theme;
}

function resolvedTheme(): "light" | "dark" {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function subscribeTheme(notify: () => void) {
  const root = document.documentElement;
  const media = matchMedia("(prefers-color-scheme: dark)");
  const update = () => {
    // Cookie writes re-render <html> with a light fallback for System mode.
    // Resolve it again, including when an account preference is saved.
    const resolved = media.matches ? "dark" : "light";
    if (root.dataset.themePref === "system" && root.dataset.theme !== resolved) {
      root.dataset.theme = resolved;
    }
    notify();
  };
  const observer = new MutationObserver(update);
  observer.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-theme-pref"] });
  media.addEventListener("change", update);
  update();
  return () => {
    observer.disconnect();
    media.removeEventListener("change", update);
  };
}

/** Switch the visible mode directly; System remains available in account settings. */
export function ThemeToggle({ initial }: { initial: Theme }) {
  const theme = useSyncExternalStore(subscribeTheme, resolvedTheme, () => initial === "dark" ? "dark" : "light");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const next = theme === "light" ? "dark" : "light";
  const Icon = theme === "light" ? Sun : Moon;
  return (
    <>
      <button
        type="button"
        disabled={pending}
        aria-busy={pending}
        onClick={() => {
          const previous = document.documentElement.dataset.themePref as Theme;
          setError("");
          applyTheme(next);
          startTransition(async () => {
            try {
              await setThemeAction(next);
              applyTheme(next);
            } catch {
              applyTheme(previous);
              setError("Theme could not be saved. Please try again.");
            }
          });
        }}
        className="group inline-flex size-10 items-center justify-center rounded-full border border-gray-300 text-gray-900 hover:border-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait"
        aria-label={`Theme: ${theme === "light" ? "Light" : "Dark"}. Switch to ${next === "light" ? "Light" : "Dark"}.`}
        title={pending ? "Saving theme…" : `Switch to ${next} mode`}
      >
        <Icon className="size-[1.1rem] transition-transform duration-700 ease-[var(--ease-luxe)] group-hover:rotate-45" aria-hidden />
      </button>
      {error && <span role="status" className="max-w-40 text-xs text-red-700">{error}</span>}
    </>
  );
}

