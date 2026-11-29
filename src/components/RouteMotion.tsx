"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";

/** The decorative wipe follows App Router navigation without touching its history or focus behavior. */
export function RouteMotion() {
  const pathname = usePathname();
  const previous = useRef(pathname);
  const curtain = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    const layer = curtain.current;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!layer?.animate || preference.matches) return;
    const animation = layer.animate([
      { transform: "translate3d(0,0,0)", opacity: 1, offset: 0 },
      { opacity: 1, offset: .48 },
      { transform: "translate3d(0,-106%,0)", opacity: .7, offset: 1 },
    ], { id: "route-wipe", duration: 555, easing: "cubic-bezier(.27,.75,.32,1)" });
    const cancel = () => animation.cancel();
    const reduce = () => { if (preference.matches) cancel(); };
    window.addEventListener("focusin", cancel, { once: true });
    preference.addEventListener("change", reduce);
    const removeListeners = () => {
      window.removeEventListener("focusin", cancel);
      preference.removeEventListener("change", reduce);
    };
    animation.addEventListener("finish", removeListeners, { once: true });
    animation.addEventListener("cancel", removeListeners, { once: true });
    return () => { removeListeners(); cancel(); };
  }, [pathname]);

  return <div ref={curtain} aria-hidden="true" className="site-route-curtain" />;
}
