import { getSiteContent } from "@/lib/site-content-server";
import { Reveal } from "@/components/Reveal";
import { FragmentLink } from "@/components/FragmentLink";
import { MotionTitle } from "@/components/MotionTitle";
import { FilesClient } from "@/components/FilesClient";
import { getLang } from "@/lib/lang";
import { getDb } from "@/db";
import { files } from "@/db/schema";
import { desc } from "drizzle-orm";
import type { Metadata } from "next";
import { Download, Upload } from "lucide-react";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const content = await getSiteContent();
  const t = content.translation(lang);
  return { title: t.files.title, description: t.files.subtitle };
}

export default async function FilesPage() {
  const lang = await getLang();
  const content = await getSiteContent();
  const t = content.translation(lang);
  let allFiles: (typeof files.$inferSelect)[] = [];
  let unavailable = false;
  try {
    allFiles = await getDb()
      .select()
      .from(files)
      .orderBy(desc(files.createdAt));
  } catch {
    unavailable = true;
    console.error("Could not load the public file library.");
  }

  return (
    <section className="py-14 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <Reveal className="max-w-3xl">
          <p className="section-label mb-5">
            {content.text(lang, "copy.5.1")}
          </p>
          <MotionTitle className="display-title">{t.files.title}</MotionTitle>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[color:var(--color-fg-muted)]">
            {content.text(lang, "copy.5.2")}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            {content.section("files.downloads") && (
              <FragmentLink href="#downloads" focusTarget className="btn-primary">
                <Download size={17} strokeWidth={1.5} aria-hidden="true" />
                {t.files.downloadsTitle}
              </FragmentLink>
            )}
            <FragmentLink href="#uploads" focusTarget className="btn-ghost">
              <Upload size={17} strokeWidth={1.5} aria-hidden="true" />
              {t.files.uploadTitle}
            </FragmentLink>
          </div>
        </Reveal>
        <FilesClient
          key={unavailable ? "unavailable" : "available"}
          initialFiles={allFiles}
          lang={lang}
          unavailable={unavailable}
        />
      </div>
    </section>
  );
}
