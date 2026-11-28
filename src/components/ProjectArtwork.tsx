import Image from "next/image";

const uppCover = "/api/media/projects/d19db826-048e-4c3e-82d3-ece880fb0392.png";
const uppPreviews = ["/project-previews/upp-progress.webp", "/project-previews/upp-nutrition.webp"];

export function ProjectArtwork({ src, priority = false }: { src: string; priority?: boolean }) {
  // The mounted pair belongs to this cover. New covers use their own image.
  const images = src === uppCover ? uppPreviews : [src];
  return (
    <span className="project-artwork" data-paired={images.length > 1 || undefined}>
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
