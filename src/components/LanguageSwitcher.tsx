"use client";

import { Languages } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { languageNavigation } from "@/lib/language-preference";
import { LANGUAGE_CHANGE_EVENT } from "@/lib/contact-draft";

type Props = { lang: Lang; label: string };

export function LanguageSwitcher({ lang, label }: Props) {
  const next: Lang = lang === "en" ? "sl" : "en";
  const code = next.toUpperCase();
  const switchLabel = lang === "sl" ? `Preklopi jezik: ${label}` : `Switch language to ${label}`;
  const toggle = () => {
    const target = languageNavigation(window.location.href, next);
    window.dispatchEvent(new Event(LANGUAGE_CHANGE_EVENT));
    document.cookie = target.cookie;
    // A client-router query change retains the root layout, including its old
    // translated header/footer and lang prop. Reload the document on a deliberate
    // language change so layout, page content, metadata and <html lang> agree.
    // No local pending/disabled state: browser Back may restore this document.
    window.location.assign(target.href);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`${code} · ${switchLabel}`}
      title={label}
      className="motion-control inline-flex h-11 items-center gap-2 rounded-lg px-2 text-xs font-medium text-fg-muted transition-colors hover:bg-surface hover:text-fg"
    >
      <Languages aria-hidden="true" size={16} strokeWidth={1.5} />
      <span>{code}</span>
    </button>
  );
}
