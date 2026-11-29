"use client";

import Image from "next/image";
import { RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { createWorkbenchMotion } from "./workbench-motion-renderer";
import styles from "./WorkbenchMotion.module.css";

export function WorkbenchMotion({ lang }: { lang: Lang }) {
  const viewport = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof createWorkbenchMotion> | null>(null);
  const [ready, setReady] = useState(false);
  const words = lang === "sl"
    ? { name: "Delovna miza", hint: "Podrsaj ali tapni za premik delov", action: "Razprši dele", done: "Deli so se premaknili." }
    : { name: "The workbench", hint: "Sweep across or tap to move the parts", action: "Scatter parts", done: "The parts moved." };
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const host = viewport.current;
    if (!host) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let revision = 0;
    let inView = false;
    let scrollFrame = 0;

    const scroll = () => {
      if (!inView || !scene.current || scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        const rect = host.getBoundingClientRect();
        const progress = Math.min(1, Math.max(0, (window.innerHeight * .36 - rect.top) / Math.max(1, rect.height)));
        scene.current?.scroll(progress);
      });
    };
    const init = () => {
      if (preference.matches || !inView || scene.current) return;
      const requested = ++revision;
      import("./workbench-motion-renderer").then(({ createWorkbenchMotion }) => {
        if (requested !== revision || preference.matches || !inView) return;
        scene.current = createWorkbenchMotion(host);
        setReady(true);
        scroll();
      }).catch(() => {
        if (requested === revision) setReady(false);
      });
    };
    const observe = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      scene.current?.setVisible(inView);
      if (inView) {
        init();
        scroll();
      }
    }, { rootMargin: "72px 0px" });
    observe.observe(host);
    window.addEventListener("scroll", scroll, { passive: true });
    const onPreference = () => {
      if (preference.matches) {
        revision++;
        scene.current?.dispose();
        scene.current = null;
        setReady(false);
        return;
      }
      init();
    };
    preference.addEventListener("change", onPreference);
    return () => {
      revision++;
      observe.disconnect();
      cancelAnimationFrame(scrollFrame);
      window.removeEventListener("scroll", scroll);
      preference.removeEventListener("change", onPreference);
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  return (
    <section className={styles.workbench} aria-label={words.name}>
      <div
        className={styles.stage}
        data-motion-ready={ready}
        onPointerMove={event => {
          if (event.pointerType === "mouse") scene.current?.move(event.clientX, event.clientY, false);
        }}
        onPointerDown={event => {
          if (event.isPrimary && event.button === 0) scene.current?.move(event.clientX, event.clientY, true);
        }}
        onPointerLeave={() => scene.current?.leave()}
      >
        <Image className={styles.poster} src="/project-previews/workbench-motion.webp" alt="" fill unoptimized sizes="(max-width: 639px) 94vw, 1280px" fetchPriority="high" />
        <div className={styles.viewport} ref={viewport} aria-hidden="true" />
      </div>
      {ready && (
          <button type="button" className={styles.scatter} onClick={() => {
            scene.current?.scatter();
            setNotice(words.done);
          }}>
            <RotateCw size={16} strokeWidth={1.5} aria-hidden="true" />
            {words.action}
          </button>
      )}
      <div className={styles.caption}>
        <p>{ready ? words.hint : words.name}</p>
        <span className="sr-only" role="status">{notice}</span>
      </div>
    </section>
  );
}
