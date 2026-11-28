import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Reveal } from "@/components/Reveal";
import { WorkshopScene } from "@/components/WorkshopScene";
import { BrickPlayground } from "@/components/BrickPlayground";
import styles from "./home.module.css";
import { getLang } from "@/lib/lang";
import { loadWorkshopProjects } from "@/lib/workshop-projects";
import { homeContentDefaults } from "@/lib/home-content-defaults";
import { simulationCopy } from "@/lib/simulation-copy";
import { getSiteContent } from "@/lib/site-content-server";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const content = await getSiteContent();
  return {
    title:
      content.profile().name +
      " — " +
      content.text(lang, "home.metadataTitle"),
    description: content.text(lang, "home.intro"),
  };
}

export default async function HomePage() {
  const lang = await getLang();
  const content = await getSiteContent();
  const resolved = Object.fromEntries(Object.keys(homeContentDefaults[lang]).map(key => [key, content.text(lang, key)]));
  const t = (key: string) => resolved["home." + key];
  const showHero = content.section("home.hero");
  const projects = showHero ? await loadWorkshopProjects(lang).catch(() => {
    console.error("Recent sketchbook projects could not be loaded.");
    return [];
  }) : [];
  return (
    <div>
      {showHero && <section className="home-hero">
        <div className="home-hero-copy">
          <p className="section-label hero-eyebrow">{t("eyebrow")}</p>
          <h1 className="home-hero-title">
            {t("titleLine1")}{" "}{t("titleLine2")}{" "}
            <span className="hero-title-accent">{t("titleLine3")}</span>
          </h1>
          <p className="home-hero-intro">{t("intro")}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/projects" className="btn-primary">
              {t("work")}
              <ArrowRight size={18} strokeWidth={1.5} aria-hidden="true" />
            </Link>
            <Link href="/contact" className="btn-ghost">{t("contact")}</Link>
          </div>
        </div>
        <WorkshopScene lang={lang} projects={projects} copy={resolved} />
      </section>}

      {content.section("home.experiments") && <section id="playground" className={styles.experiments} aria-labelledby="home-play-heading">
        <div className={styles.experimentContent}>
          <div className={styles.experimentIntro}>
            <div>
              <p className="section-label">{t("playLabel")}</p>
              <h2 id="home-play-heading">{t("playTitle")}</h2>
            </div>
            <p>{t("playIntro")}</p>
          </div>
          <div className={styles.experimentLinks}>
            <Link href="/play" prefetch={false}>
              <div className={styles.studyArt} aria-hidden="true">
                <Image src="/simulation/previews/coast.webp" alt="" fill unoptimized sizes="(max-width: 767px) 94vw, 720px" />
              </div>
              <div className={styles.studyText}><span>{simulationCopy[lang].worldCategory}</span><strong>{t("playWorld")}</strong><ArrowUpRight size={18} strokeWidth={1.5} aria-hidden="true" /></div>
            </Link>
            <Link href="/play?scene=paper" prefetch={false}>
              <div className={styles.studyArt} aria-hidden="true">
                <Image src="/simulation/previews/paper.webp" alt="" fill unoptimized sizes="(max-width: 767px) 94vw, 500px" />
              </div>
              <div className={styles.studyText}><span>{simulationCopy[lang].paperCategory}</span><strong>{t("playPaper")}</strong><ArrowUpRight size={18} strokeWidth={1.5} aria-hidden="true" /></div>
            </Link>
          </div>
        </div>
      </section>}

      {content.section("home.services") && <section id="services" className={styles.services}>
        <div className="section-heading-row">
          <Reveal>
            <p className="section-label">{t("servicesLabel")}</p>
            <h2 className="display-title mt-4">{t("servicesTitle")}</h2>
            <p className="section-intro">{t("servicesIntro")}</p>
          </Reveal>
          <Link href="/services" className="link-arrow">
            {t("serviceLink")}
            <ArrowUpRight size={17} />
          </Link>
        </div>
        <div className={styles.serviceList}>
          {content.serviceOfferings(lang).map((service) => (
            <Link key={service.id} href={`/services#${service.id}`} className={styles.service}>
              <div><h3>{service.title}</h3><p>{service.summary}</p></div>
              <ArrowUpRight size={18} strokeWidth={1.5} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>}

      {content.section("home.about") && <section id="about" className="section-rule home-about mx-auto max-w-7xl px-5 sm:px-8">
        <Reveal>
          <p className="section-label">{t("aboutLabel")}</p>
          <div className={styles.about}>
            <div className={styles.aboutCopy}>
              <h2 className="display-title">{t("aboutTitle")}</h2>
              <p className="section-intro !mt-0">{t("aboutText")}</p>
              <Link href="/about" className="link-arrow mt-6">
                {t("aboutLink")}
                <ArrowUpRight size={17} />
              </Link>
            </div>
            {content.section("home.playground") && <BrickPlayground lang={lang} copy={resolved} />}
          </div>
        </Reveal>
      </section>}
    </div>
  );
}
