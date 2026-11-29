import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { MotionTitle } from "@/components/MotionTitle";
import { ProjectArtwork } from "@/components/ProjectArtwork";
import { Reveal } from "@/components/Reveal";
import { getLang } from "@/lib/lang";
import { loadFeaturedProjects } from "@/lib/featured-projects";
import { getSiteContent } from "@/lib/site-content-server";
import type { Metadata } from "next";
import styles from "./home.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const content = await getSiteContent();
  return {
    title: content.profile().name + " — " + content.text(lang, "home.metadataTitle"),
    description: content.text(lang, "home.intro"),
  };
}

export default async function HomePage() {
  const lang = await getLang();
  const content = await getSiteContent();
  const t = (key: string) => content.text(lang, "home." + key);
  const showHero = content.section("home.hero");
  const projects = showHero ? await loadFeaturedProjects(lang).catch(() => {
    console.error("Featured projects could not be loaded.");
    return [];
  }) : [];
  const [feature, ...otherProjects] = projects;

  return (
    <>
      {showHero && (
        <div className={styles.paper} data-surface="paper">
          <section className={styles.hero}>
            <div>
              <p className={styles.eyebrow}>{t("eyebrow")}</p>
              <MotionTitle className={styles.title} segments={[
                { text: t("titleLine1") },
                { text: t("titleLine2") },
                { text: t("titleLine3"), accent: true },
              ]} />
            </div>
            <div className={styles.intro}>
              <p>{t("intro")}</p>
              <div className={styles.links}>
                <Link href="/projects" className={`btn-primary ${styles.primary}`}>
                  {t("work")}
                  <ArrowRight size={18} strokeWidth={1.5} aria-hidden="true" />
                </Link>
                <Link href="/contact" className="link-arrow">{t("contact")}</Link>
              </div>
            </div>
          </section>

          {feature && <section id="work" className={styles.work} aria-labelledby="selected-work">
            <div className={styles.sectionBar}>
              <h2 id="selected-work">{t("featuredTitle")}</h2>
              <Link href="/projects" className="link-arrow">
                {t("allProjects")}
                <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </div>
            <Link href={feature.href} className={styles.feature}>
              {feature.image && <div className={styles.featureArt} aria-hidden="true">
                <ProjectArtwork src={feature.image} priority featured />
              </div>}
              <div className={styles.featureCaption}>
                <div>
                  <p className="section-label">{content.categoryLabel(lang, feature.category)}</p>
                  <h3>{feature.title}</h3>
                </div>
                <p>{feature.summary}</p>
                <span className={styles.featureArrow} aria-hidden="true"><ArrowUpRight size={24} strokeWidth={1.5} /></span>
              </div>
            </Link>
            {otherProjects.length > 0 && <div className={styles.otherProjects}>
              {otherProjects.map(project => (
                <Link key={project.id} href={project.href} className={styles.otherProject}>
                  <span>{project.title}</span>
                  <span>{content.categoryLabel(lang, project.category)}</span>
                  <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
                </Link>
              ))}
            </div>}
          </section>}
        </div>
      )}

      {content.section("home.services") && <section id="services" className={styles.services} aria-labelledby="home-services">
        <Reveal className={styles.sectionIntro}>
          <p className="section-label">{t("servicesLabel")}</p>
          <h2 id="home-services" className="display-title">{t("servicesTitle")}</h2>
          <p>{t("servicesIntro")}</p>
          <Link href="/services" className="link-arrow">
            {t("serviceLink")}
            <ArrowUpRight size={17} strokeWidth={1.5} aria-hidden="true" />
          </Link>
        </Reveal>
        <div className={styles.serviceList}>
          {content.serviceOfferings(lang).map((service, index) => (
            <Reveal key={service.id} delay={Math.min(index * .035, .14)}>
              <Link href={`/services#${service.id}`} className={styles.service}>
                <div><h3>{service.title}</h3><p>{service.summary}</p></div>
                <ArrowUpRight size={18} strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </Reveal>
          ))}
        </div>
      </section>}

      {content.section("home.about") && <section id="about" className={styles.about} aria-labelledby="home-about">
        <Reveal>
          <p className="section-label">{t("aboutLabel")}</p>
          <h2 id="home-about" className="display-title">{t("aboutTitle")}</h2>
        </Reveal>
        <Reveal delay={.075} className={styles.aboutText}>
          <p>{t("aboutText")}</p>
          <Link href="/about" className="link-arrow">
            {t("aboutLink")}
            <ArrowUpRight size={17} strokeWidth={1.5} aria-hidden="true" />
          </Link>
        </Reveal>
      </section>}
    </>
  );
}
