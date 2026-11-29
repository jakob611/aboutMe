import { getSiteContent } from "@/lib/site-content-server";
import Link from "next/link";
import { FragmentLink } from "@/components/FragmentLink";
import { BrandLogo } from "@/components/BrandLogo";
import { Reveal } from "@/components/Reveal";
import { ArrowUp, ArrowUpRight, Mail } from "lucide-react";
import type { Translation, Lang } from "@/lib/i18n";

type Props = { lang: Lang; t: Translation };

function isProfile(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.pathname !== "/";
  } catch {
    return false;
  }
}

export async function Footer({ lang, t }: Props) {
  const content = await getSiteContent();
  const year = new Date().getFullYear();
  const email =
    /^\S+@\S+\.\S+$/.test(content.profile().email) &&
    !/@example\.(com|org|net)$/.test(content.profile().email)
      ? content.profile().email
      : "";
  const profiles = [
    { label: content.text(lang, "copy.1.1"), url: content.profile().github },
    { label: content.text(lang, "copy.1.2"), url: content.profile().linkedin },
    { label: content.text(lang, "copy.1.3"), url: content.profile().instagram },
    { label: content.text(lang, "copy.1.4"), url: content.profile().twitter },
  ].filter((profile) => isProfile(profile.url));

  return (
    <footer className="motion-footer relative z-10 mt-12 border-t border-border">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-8 md:grid-cols-12 md:py-12">
        <Reveal className="md:col-span-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-lg font-medium"
          >
            <BrandLogo size={32} />
            <span>{content.profile().name}</span>
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-[color:var(--color-fg-muted)]">
            {content.text(lang, "copy.1.5")}
          </p>
        </Reveal>
        <Reveal className="md:col-span-3" delay={.06}>
          <h2 className="mb-3 text-sm font-medium">
            {content.text(lang, "copy.1.6")}
          </h2>
          <ul className="space-y-3 text-sm text-[color:var(--color-fg-muted)]">
            {[
              { href: "/projects", label: t.nav.projects },
              { href: "/play", label: content.text(lang, "home.playNav") },
              { href: "/about", label: t.nav.about },
              { href: "/services", label: t.nav.services },
              { href: "/files", label: t.nav.files },
              { href: "/donate", label: t.nav.donate },
            ].map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  prefetch={link.href === "/play" ? false : undefined}
                  className="transition-colors hover:text-[color:var(--color-fg)]"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal className="md:col-span-3" delay={.12}>
          <h2 className="mb-3 text-sm font-medium">
            {content.text(lang, "copy.1.7")}
          </h2>
          <ul className="space-y-3 text-sm text-[color:var(--color-fg-muted)]">
            <li>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 transition-colors hover:text-[color:var(--color-fg)]"
              >
                {t.nav.contact}
                <ArrowUpRight aria-hidden="true" size={13} />
              </Link>
            </li>
            {email && (
              <li>
                <a
                  href={`mailto:${email}`}
                  className="inline-flex max-w-full items-center gap-2 break-all transition-colors hover:text-[color:var(--color-fg)]"
                >
                  <Mail aria-hidden="true" size={13} className="shrink-0" />
                  {email}
                </a>
              </li>
            )}
            {profiles.map((profile) => (
              <li key={profile.label}>
                <a
                  href={profile.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 transition-colors hover:text-[color:var(--color-fg)]"
                >
                  {profile.label}
                  <ArrowUpRight aria-hidden="true" size={13} />
                  <span className="sr-only">
                    {content.text(lang, "copy.1.8")}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] px-5 py-6 text-xs text-[color:var(--color-fg-muted)] sm:px-8">
        <p>
          © {year} {content.profile().name}
        </p>
        <FragmentLink
          href="#top"
          className="inline-flex items-center gap-2 transition-colors hover:text-[color:var(--color-fg)]"
        >
          {content.text(lang, "copy.1.9")}
          <ArrowUp aria-hidden="true" size={13} />
        </FragmentLink>
      </div>
    </footer>
  );
}
