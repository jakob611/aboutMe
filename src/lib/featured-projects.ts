import { desc, sql } from "drizzle-orm";
import { getDb } from "../db";
import { projects } from "../db/schema";
import type { Lang } from "./i18n";
import { normalizeProjectMedia } from "./project-media";

export async function loadFeaturedProjects(lang: Lang) {
  const rows = await getDb()
    .select({
      id: projects.id, slug: projects.slug, category: projects.category,
      titleEn: projects.titleEn, titleSl: projects.titleSl,
      summaryEn: projects.summaryEn, summarySl: projects.summarySl,
      coverImage: projects.coverImage, gallery: projects.gallery,
    })
    .from(projects)
    .orderBy(desc(sql<boolean>`coalesce(${projects.featured}, false)`), desc(projects.createdAt), desc(projects.id))
    .limit(4);
  return rows.map(row => ({
    id: row.id,
    href: "/projects/" + encodeURIComponent(row.slug),
    category: row.category,
    title: lang === "sl" ? row.titleSl : row.titleEn,
    summary: lang === "sl" ? row.summarySl : row.summaryEn,
    image: row.coverImage || normalizeProjectMedia(row.gallery).images[0]?.url || null,
  }));
}
