"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef, type ReactNode } from "react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

// The website's scroll motion. It wraps the page and finds what to move by a
// data attribute, so the page itself stays a server component:
//   data-reveal  blocks that rise into place as they come into view.
// Nothing moves for visitors who ask their system for reduced motion.
export function SiteMotion({ className, children }: { className: string; children: ReactNode }) {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const blocks = gsap.utils.toArray<HTMLElement>("[data-reveal]", root.current);
        gsap.set(blocks, { autoAlpha: 0, y: 32 });
        ScrollTrigger.batch(blocks, {
          start: "top 88%",
          once: true,
          onEnter: (batch) => gsap.to(batch, { autoAlpha: 1, y: 0, duration: 0.8, ease: "power3.out", stagger: 0.12, overwrite: true }),
        });

        // Fonts and lazy images change heights after load: measure again.
        const refresh = () => ScrollTrigger.refresh();
        window.addEventListener("load", refresh);
        void document.fonts?.ready.then(refresh);
        return () => window.removeEventListener("load", refresh);
      });
    },
    { scope: root },
  );

  return (
    <main ref={root} className={className}>
      {children}
    </main>
  );
}
