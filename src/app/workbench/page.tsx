import Link from "next/link";
import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { TileStudio } from "@/components/tile-studio/TileStudio";
import { MotionTitle } from "@/components/MotionTitle";
import styles from "@/components/tile-studio/TileStudio.module.css";
import { getLang } from "@/lib/lang";
import { tileCopy } from "@/lib/tile-copy";

export async function generateMetadata(): Promise<Metadata> {
  const { title, intro } = tileCopy[await getLang()];
  return { title, description: intro };
}

export default async function WorkbenchPage() {
  const lang = await getLang();
  const t = tileCopy[lang];
  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <MotionTitle>{t.title}</MotionTitle>
        <p>{t.intro}</p>
      </header>
      <TileStudio lang={lang} />
      <Link href="/play" prefetch={false} className="link-arrow">
        {t.simulations}
        <ArrowUpRight size={17} aria-hidden="true" />
      </Link>
    </div>
  );
}
