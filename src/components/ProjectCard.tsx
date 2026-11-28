"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { useSiteContent } from "./SiteContentProvider";
import type { SourceVisibility } from "@/lib/project-media";

export type Project = {
  id: number;
  slug: string;
  titleEn: string;
  titleSl: string;
  summaryEn: string;
  summarySl: string;
  category: string;
  coverImage: string | null;
  linkUrl: string | null;
  repoUrl: string | null;
  tags: string[] | null;
  sourceVisibility?: SourceVisibility;
};
type Props = { project: Project; lang: Lang };

export function ProjectCard({ project, lang }: Props) {
  const content = useSiteContent();
  const title = lang === "sl" ? project.titleSl : project.titleEn;
  const summary = lang === "sl" ? project.summarySl : project.summaryEn;
  const category = content.categoryLabel(lang, project.category);
  const tags = (project.tags ?? []).slice(0, 3);
  return (
    <Link
      href={`/projects/${project.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-surface transition-colors hover:border-border-strong hover:bg-surface-2"
    >
      {project.coverImage && (
        <div className="relative aspect-video overflow-hidden border-b border-border bg-bg-soft">
          <Image
            src={project.coverImage}
            alt=""
            fill
            unoptimized
            sizes="(max-width: 639px) 100vw, 576px"
            className="object-contain"
          />
        </div>
      )}
      <div className="flex grow flex-col p-5 sm:p-6">
        <div className="mb-2 flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-fg-muted">
          <span>{category}</span>
          {project.sourceVisibility === "closed" && <span>{content.text(lang, "projects.closed")}</span>}
        </div>
        <h2 className="text-2xl font-medium [overflow-wrap:anywhere]">
          {title}
        </h2>
        <p className="mt-2 mb-5 line-clamp-3 text-sm leading-relaxed text-fg-muted [overflow-wrap:anywhere]">
          {summary}
        </p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border pt-4 text-[13px]">
          {tags.length > 0 && <span className="text-fg-muted [overflow-wrap:anywhere]">{tags.join(" · ")}</span>}
          <span className="inline-flex items-center gap-2 text-accent-2 group-hover:underline group-focus-visible:underline">
            {content.text(lang, "projects.notes")}
            <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  );
}
