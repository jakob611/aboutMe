"use client";
import { useSiteContent } from "@/components/SiteContentProvider";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { BrandLogo } from "@/components/BrandLogo";
import type { Translation, Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { synchronizeDocumentLanguage } from "@/lib/language-lifecycle";

type Props = { lang: Lang; t: Translation; name: string };

export function Navbar({ lang, t, name }: Props) {
  const content = useSiteContent();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const trackRef = useRef<HTMLUListElement>(null);
  const links = [
    { href: "/projects", label: t.nav.projects },
    { href: "/services", label: t.nav.services },
    { href: "/about", label: t.nav.about },
  ];
  const filesLink = { href: "/files", label: t.nav.files };
  const isCurrent = (href: string) =>
    pathname === href || pathname.startsWith(href + "/");
  useEffect(
    () =>
      synchronizeDocumentLanguage(lang, {
        document,
        browser: window,
      }),
    [lang],
  );

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const align = () => {
      const active = track.querySelector<HTMLElement>('[aria-current="page"]');
      track.style.setProperty("--nav-active", active ? "1" : "0");
      if (!active || !track.clientWidth) return;
      track.style.setProperty("--nav-x", active.getBoundingClientRect().left - track.getBoundingClientRect().left + "px");
      track.style.setProperty("--nav-width", active.offsetWidth + "px");
      track.dataset.inkReady = "";
    };
    align();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(align);
    observer?.observe(track);
    track.querySelectorAll("a").forEach(link => observer?.observe(link));
    return () => observer?.disconnect();
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !headerRef.current?.contains(event.target)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () =>
      document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [open]);

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || !open) return;
    event.preventDefault();
    setOpen(false);
    toggleRef.current?.focus();
  };

  return (
    <header
      ref={headerRef}
      onKeyDown={handleKeyDown}
      data-surface={pathname === "/" ? "paper" : undefined}
      className="site-header sticky top-0 z-50 border-b border-border bg-bg"
    >
      <nav
        aria-label={content.text(lang, "copy.0.1")}
        className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-2 px-5 sm:px-8"
      >
        <Link
          href="/"
          onClick={() => setOpen(false)}
          className="flex min-w-0 items-center gap-2"
          aria-label={`${name} — ${t.nav.home}`}
          aria-current={pathname === "/" ? "page" : undefined}
        >
          <BrandLogo size={32} />
          <span className="hidden truncate text-sm font-medium min-[370px]:inline">
            {name}
          </span>
        </Link>
        <ul ref={trackRef} className="site-nav-track relative hidden items-center gap-1 lg:flex">
          <li className="site-nav-indicator" aria-hidden="true" />
          {[...links, filesLink].map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={isCurrent(link.href) ? "page" : undefined}
                className={cn(
                  "motion-control relative flex min-h-11 items-center rounded-lg px-3 text-sm transition-colors",
                  isCurrent(link.href)
                    ? "bg-surface-2 text-accent-2"
                    : "text-fg-muted hover:bg-surface hover:text-fg",
                )}
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          <Link
            href={filesLink.href}
            onClick={() => setOpen(false)}
            aria-current={isCurrent(filesLink.href) ? "page" : undefined}
            className="motion-control inline-flex min-h-11 items-center rounded-lg px-2 text-xs font-medium text-fg-muted hover:bg-surface aria-[current=page]:text-accent-2 lg:hidden"
          >
            {filesLink.label}
          </Link>
          <LanguageSwitcher lang={lang} label={t.common.switchLang} />
          <Link
            href="/contact"
            onClick={() => setOpen(false)}
            aria-current={pathname === "/contact" ? "page" : undefined}
            className="motion-control inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg border border-border-strong px-3 text-xs font-medium transition-colors hover:bg-surface-2 aria-[current=page]:bg-surface-2 sm:text-sm"
          >
            <span className="sm:hidden">{t.nav.contact}</span>
            <span className="hidden sm:inline">
              {content.text(lang, "copy.0.2")}
            </span>
          </Link>
          <button
            ref={toggleRef}
            type="button"
            aria-label={
              open
                ? content.text(lang, "copy.0.3")
                : content.text(lang, "copy.0.4")
            }
            aria-expanded={open}
            aria-controls={open ? "mobile-navigation" : undefined}
            className="motion-control inline-flex h-11 w-11 items-center justify-center rounded-lg text-fg hover:bg-surface-2 lg:hidden"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? (
              <X aria-hidden="true" size={18} strokeWidth={1.5} />
            ) : (
              <Menu aria-hidden="true" size={18} strokeWidth={1.5} />
            )}
          </button>
        </div>
      </nav>
      {open && (
        <nav
          id="mobile-navigation"
          aria-label={
            content.text(lang, "copy.0.5")
          }
          className="site-mobile-menu border-t border-border bg-bg lg:hidden"
        >
          <ul className="mx-auto grid max-w-7xl gap-1 px-5 py-4 sm:px-8">
            {links.map(
              (link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={() => setOpen(false)}
                    aria-current={isCurrent(link.href) ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors hover:bg-surface-2",
                      isCurrent(link.href)
                        ? "bg-white/[0.05] text-[color:var(--color-accent-2)]"
                        : "text-[color:var(--color-fg-muted)]",
                    )}
                  >
                    {link.label}
                    <ArrowUpRight aria-hidden="true" size={16} strokeWidth={1.5} />
                  </Link>
                </li>
              ),
            )}
          </ul>
        </nav>
      )}
      <div className="site-scroll-ink" aria-hidden="true" />
    </header>
  );
}
