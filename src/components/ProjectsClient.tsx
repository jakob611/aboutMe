"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Search, X } from "lucide-react";
import { ProjectCard, type Project } from "@/components/ProjectCard";
import { Reveal } from "@/components/Reveal";
import type { Lang } from "@/lib/i18n";
import { useSiteContent } from "@/components/SiteContentProvider";
import { cn } from "@/lib/utils";
import { PROJECT_CATEGORY_IDS, normalizeProjectCategory } from "@/lib/project-categories";

type Props = { projects: Project[]; lang: Lang; initialCategory?: Category };
const CATEGORIES = ["all", ...PROJECT_CATEGORY_IDS] as const;
type Category = (typeof CATEGORIES)[number];
const normalize = (text: string) =>
  text
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export function ProjectsClient({
  projects,
  lang,
  initialCategory = "all",
}: Props) {
  const content = useSiteContent();
  const t = content.translation(lang).projects;
  const [active, setActive] = useState<Category>(initialCategory);
  const [query, setQuery] = useState("");
  const labels = {
    all: t.filterAll,
    ...Object.fromEntries(PROJECT_CATEGORY_IDS.map(category => [category, content.categoryLabel(lang, category)])),
  } as Record<Category, string>;
  const categoryOf = (project: Project) =>
    normalizeProjectCategory(project.category);
  const term = normalize(query.trim());
  const filtered = projects.filter(
    (project) =>
      (active === "all" || categoryOf(project) === active) &&
      (!term ||
        normalize(
          [
            project.titleEn,
            project.titleSl,
            project.summaryEn,
            project.summarySl,
            ...(project.tags ?? []),
          ].join(" "),
        ).includes(term)),
  );
  useEffect(() => {
    const restoreCategory = () => {
      const value = new URL(window.location.href).searchParams.get("category");
      setActive(
        CATEGORIES.includes(value as Category) ? (value as Category) : "all",
      );
    };
    window.addEventListener("popstate", restoreCategory);
    return () => window.removeEventListener("popstate", restoreCategory);
  }, []);
  const selectCategory = (category: Category) => {
    setActive(category);
    const url = new URL(window.location.href);
    if (category === "all") url.searchParams.delete("category");
    else url.searchParams.set("category", category);
    if (url.href !== window.location.href)
      window.history.pushState(null, "", url);
  };
  const reset = () => {
    selectCategory("all");
    setQuery("");
  };
  return (
    <>
      <div className="mt-8 flex flex-col gap-4 border-y border-border py-4 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="flex flex-wrap gap-1"
          role="group"
          aria-label={content.text(lang, "projects.categoryLabel")}
        >
          {CATEGORIES.map((category) => (
            <button
              type="button"
              key={category}
              aria-pressed={active === category}
              onClick={() => selectCategory(category)}
              className={cn(
                  "motion-control inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm transition-colors",
                active === category
                  ? "bg-surface-2 text-accent-2"
                  : "text-fg-muted hover:bg-surface hover:text-fg",
              )}
            >
              {labels[category]}
              <span className="text-xs tabular-nums">
                {category === "all"
                  ? projects.length
                  : projects.filter(
                      (project) => categoryOf(project) === category,
                    ).length}
              </span>
            </button>
          ))}
        </div>
        <div className="relative w-full lg:max-w-64" role="search">
          <label htmlFor="project-search" className="sr-only">
            {content.text(lang, "projects.searchLabel")}
          </label>
          <Search
            size={16}
            strokeWidth={1.5}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--color-fg-muted)]"
            aria-hidden="true"
          />
          <input
            id="project-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={content.text(lang, "projects.searchPlaceholder")}
            className="input !py-2 !pl-9 !pr-12 text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={content.text(lang, "projects.clearSearch")}
              className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-fg-muted hover:text-fg"
            >
              <X size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <p
        className="my-5 text-sm text-fg-muted tabular-nums"
        role="status"
        aria-live="polite"
      >
        {content.text(lang, "projects.showing").replaceAll("{shown}", String(filtered.length)).replaceAll("{total}", String(projects.length))}
      </p>
      {filtered.length ? (
        <div className={cn("grid gap-6", filtered.length === 1 ? "max-w-xl" : "sm:grid-cols-2 lg:grid-cols-3")}>
          {filtered.map((project, index) => (
            <Reveal key={project.id} delay={Math.min(.18,index*.045)} className="h-full min-w-0">
              <ProjectCard project={project} lang={lang} />
            </Reveal>
          ))}
        </div>
      ) : (
        <div className="motion-panel-in surface-panel flex min-h-64 flex-col items-start justify-center rounded-2xl p-7 sm:p-10">
          <span className="section-label">
            {content.text(lang, "projects.emptyEyebrow")}
          </span>
          <h2 className="mt-4 text-2xl font-medium tracking-tight">
            {projects.length
              ? content.text(lang, "projects.noMatches")
              : t.noProjects}
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[color:var(--color-fg-muted)]">
            {projects.length
              ? content.text(lang, "projects.searchHint")
              : content.text(lang, "projects.emptyHint")}
          </p>
          {projects.length ? (
            <button
              type="button"
              onClick={reset}
              className="btn-ghost mt-6 text-sm"
            >
              {content.text(lang, "projects.clearFilters")}
              <X size={13} />
            </button>
          ) : (
            <Link href="/contact" className="link-arrow mt-6 text-sm">
              {content.text(lang, "projects.contactIdea")}
              <ArrowUpRight size={14} />
            </Link>
          )}
        </div>
      )}
    </>
  );
}
