"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Download, Undo2 } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { tileCopy } from "@/lib/tile-copy";
import { EDITOR_SIZE, MAX_LEVEL, TILE_WIDTH, flatTile, makeTileMesh, rippleTile, tileStl } from "@/lib/tile-mesh";
import type { createTileViewer } from "./tile-viewer";
import styles from "./TileStudio.module.css";

export function TileStudio({ lang }: { lang: Lang }) {
  const t = tileCopy[lang];
  const [design, setDesign] = useState<{ levels: readonly number[]; history: readonly (readonly number[])[] }>({ levels: rippleTile, history: [] });
  const [tool, setTool] = useState<1 | -1>(1);
  const [point, setPoint] = useState(0);
  const [notice, setNotice] = useState("");
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const viewport = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const viewer = useRef<ReturnType<typeof createTileViewer> | null>(null);
  const mesh = useMemo(() => makeTileMesh(design.levels), [design.levels]);
  const latestMesh = useRef(mesh);

  useEffect(() => {
    latestMesh.current = mesh;
    viewer.current?.setMesh(mesh);
  }, [mesh]);

  useEffect(() => {
    let cancelled = false;
    import("./tile-viewer").then(({ createTileViewer }) => {
      if (cancelled || !viewport.current) return;
      viewer.current = createTileViewer(viewport.current);
      viewer.current.setMesh(latestMesh.current);
      setStatus("ready");
    }).catch(() => {
      if (!cancelled) setStatus("unavailable");
    });
    return () => {
      cancelled = true;
      viewer.current?.dispose();
      viewer.current = null;
    };
  }, []);

  const apply = (change: (levels: readonly number[]) => readonly number[]) => {
    setNotice("");
    setDesign(previous => {
      const levels = change(previous.levels);
      if (levels.every((level, i) => level === previous.levels[i])) return previous;
      return { levels, history: [...previous.history.slice(-31), previous.levels] };
    });
  };

  const adjust = (index: number) => apply(levels => levels.map((level, i) =>
    i === index ? Math.max(0, Math.min(MAX_LEVEL, level + tool)) : level,
  ));

  const undo = () => {
    setNotice("");
    setDesign(previous => {
      const levels = previous.history.at(-1);
      return levels ? { levels, history: previous.history.slice(0, -1) } : previous;
    });
  };

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const row = Math.floor(index / EDITOR_SIZE);
    const column = index % EDITOR_SIZE;
    const moves: Record<string, number> = {
      ArrowLeft: column > 0 ? index - 1 : index,
      ArrowRight: column < EDITOR_SIZE - 1 ? index + 1 : index,
      ArrowUp: row > 0 ? index - EDITOR_SIZE : index,
      ArrowDown: row < EDITOR_SIZE - 1 ? index + EDITOR_SIZE : index,
    };
    const target = moves[event.key];
    if (target === undefined) return;
    event.preventDefault();
    (grid.current?.children[target] as HTMLButtonElement | undefined)?.focus();
  }

  const download = () => {
    const url = URL.createObjectURL(new Blob([tileStl(mesh)], { type: "model/stl" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "tile-studio.stl";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice(t.saved);
  };

  return (
    <div className={styles.studio}>
      <section className={styles.preview + " motion-media-in"} aria-label={t.preview}>
        <div className={styles.stage} data-preview-status={status}>
          <div ref={viewport} className={styles.viewport} />
          <span className={styles.size}>{TILE_WIDTH} × {TILE_WIDTH} mm</span>
          {status !== "ready" && <p className={styles.previewStatus} role="status">{status === "loading" ? t.loading : t.fallback}</p>}
        </div>
        {status === "ready" && (
          <div className={styles.viewBar}>
            <p>{t.viewHint}</p>
            <div className={styles.turn}>
              <button type="button" aria-label={t.left} onClick={() => viewer.current?.turn(-Math.PI / 8)}><ArrowLeft size={17} aria-hidden="true" /></button>
              <button type="button" aria-label={t.right} onClick={() => viewer.current?.turn(Math.PI / 8)}><ArrowRight size={17} aria-hidden="true" /></button>
            </div>
          </div>
        )}
      </section>
      <section className={styles.editor + " motion-panel-in"} aria-labelledby="tile-editor-heading">
        <h2 id="tile-editor-heading">{t.surface}</h2>
        <p id="tile-editor-help" className={styles.instructions}>{t.instructions}</p>
        <div className={styles.tools}>
          <button type="button" aria-pressed={tool === 1} onClick={() => setTool(1)}><ArrowUp size={16} aria-hidden="true" />{t.raise}</button>
          <button type="button" aria-pressed={tool === -1} onClick={() => setTool(-1)}><ArrowDown size={16} aria-hidden="true" />{t.lower}</button>
          <button type="button" disabled={!design.history.length} onClick={undo}><Undo2 size={16} aria-hidden="true" />{t.undo}</button>
        </div>
        <div className={styles.grid} ref={grid} role="group" aria-label={t.grid} aria-describedby="tile-editor-help">
          {design.levels.map((level, index) => {
            const label = t.point.replace("{row}", String(Math.floor(index / EDITOR_SIZE) + 1))
              .replace("{column}", String(index % EDITOR_SIZE + 1)).replace("{level}", String(level)).replace("{max}", String(MAX_LEVEL));
            return (
              <button
                type="button"
                key={index}
                data-level={level}
                tabIndex={point === index ? 0 : -1}
                aria-label={label}
                onFocus={() => setPoint(index)}
                onKeyDown={event => moveFocus(event, index)}
                onClick={() => adjust(index)}
              ><span aria-hidden="true">{level}</span></button>
            );
          })}
        </div>
        <div className={styles.presets}>
          <button type="button" onClick={() => apply(() => rippleTile)}>{t.ripple}</button>
          <button type="button" onClick={() => apply(flatTile)}>{t.flat}</button>
        </div>
        <button type="button" className={styles.download} onClick={download}><Download size={18} aria-hidden="true" />{t.export}</button>
        <p className={styles.notice} role="status">{notice}</p>
      </section>
    </div>
  );
}
