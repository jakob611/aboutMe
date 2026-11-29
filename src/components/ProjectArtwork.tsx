"use client";

import Image from "next/image";
import type { PointerEvent } from "react";

const uppCover = "/api/media/projects/d19db826-048e-4c3e-82d3-ece880fb0392.png";
const uppPreviews = ["/project-previews/upp-progress.webp", "/project-previews/upp-nutrition.webp"];

export function ProjectArtwork({ src, priority = false, featured = false }: { src: string; priority?: boolean; featured?: boolean }) {
  // The mounted pair belongs to this cover. New covers use their own image.
  const images = src === uppCover
    ? featured ? [...uppPreviews, "/project-previews/upp-achievements.webp"] : uppPreviews
    : [src];
  const move = (event: PointerEvent<HTMLSpanElement>) => {
    if (event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--art-x", ((event.clientX - box.left) / box.width - .5) * 20 + "px");
    event.currentTarget.style.setProperty("--art-y", ((event.clientY - box.top) / box.height - .5) * 14 + "px");
  };
  return (
    <span className="project-artwork" data-featured={featured || undefined} data-paired={images.length > 1 || undefined} onPointerMove={move} onPointerLeave={event => {
      event.currentTarget.style.removeProperty("--art-x");
      event.currentTarget.style.removeProperty("--art-y");
    }}>
      {images.map((image, index) => (
        <span key={image}>
          <Image
            src={image}
            alt=""
            fill
            unoptimized
            sizes="(max-width: 639px) 100vw, 640px"
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority && index === 0 ? "high" : undefined}
          />
        </span>
      ))}
    </span>
  );
}
