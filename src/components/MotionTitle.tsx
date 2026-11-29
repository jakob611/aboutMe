import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

type Props =
  | { children: string; segments?: never; className?: string }
  | { children?: never; segments: { text: string; accent?: boolean }[]; className?: string };

export function MotionTitle({ children, segments, className }: Props) {
  const words = (segments ?? [{ text: children ?? "", accent: false }]).flatMap(({ text, accent }) =>
    text.trim().split(/\s+/).filter(Boolean).map(word => ({ word, accent })),
  );
  return (
    <h1 className={cn("motion-title", className)}>
      {words.map(({ word, accent }, index) => (
        <span key={index}>
          <span className="motion-word">
            <span className={accent ? "text-accent-2" : undefined} style={{ "--word-delay": Math.min(index, 10) * 46 + "ms" } as CSSProperties}>
              {word}
            </span>
          </span>{index < words.length - 1 ? " " : null}
        </span>
      ))}
    </h1>
  );
}
