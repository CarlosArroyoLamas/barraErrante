"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";

interface IntroProps {
  markSvg: string;
  wordmarkSvg: string;
  proximamenteSvg: string;
}

const SESSION_KEY = "barra-errante-intro-seen";

export default function Intro({ markSvg, wordmarkSvg, proximamenteSvg }: IntroProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!rootRef.current) return;

    // Scope GSAP queries to this component instance.
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: "power4.out" } });

      // Initial state (CSS already hides things; this is belt + suspenders).
      gsap.set(".watermark", { opacity: 0, scale: 1.08, transformOrigin: "50% 50%" });
      gsap.set(".wordmark .l", { yPercent: 120, scale: 1, opacity: 1 });
      gsap.set(".proximamente-wrap", { opacity: 0, y: 8 });

      // Regular letters cascade in first
      tl.to(".wordmark .l:not(.bold)", {
        yPercent: 0,
        duration: 1.0,
        stagger: { each: 0.07, from: "start" },
      });

      // Bold cluster lands with elastic punch
      tl.to(
        ".wordmark .l.bold",
        {
          yPercent: 0,
          duration: 1.1,
          ease: "expo.out",
          stagger: { each: 0.08 },
        },
        "-=0.7"
      );

      tl.fromTo(
        ".wordmark .l.bold",
        { scale: 1.12 },
        {
          scale: 1,
          duration: 0.7,
          ease: "elastic.out(1, 0.55)",
          stagger: 0.06,
        },
        "-=0.6"
      );

      // Watermark blooms behind the letters from the start
      tl.to(
        ".watermark",
        { opacity: 0.13, scale: 1, duration: 1.6, ease: "power2.out" },
        0
      );

      // próximamente tagline resolves last
      tl.to(
        ".proximamente-wrap",
        { opacity: 0.85, y: 0, duration: 0.7, ease: "power2.out" },
        "+=0.15"
      );

      // If the visitor has already seen the intro this session, jump to end.
      if (typeof window !== "undefined" && sessionStorage.getItem(SESSION_KEY)) {
        tl.progress(1);
      } else if (typeof window !== "undefined") {
        sessionStorage.setItem(SESSION_KEY, "1");
      }
    }, rootRef);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={rootRef}>
      <div
        className="watermark"
        aria-hidden="true"
      >
        <div className="mark" dangerouslySetInnerHTML={{ __html: markSvg }} />
      </div>
      <div className="stage">
        <div className="wordmark-wrap">
          <div
            className="wordmark"
            dangerouslySetInnerHTML={{ __html: wordmarkSvg }}
          />
        </div>
      </div>
      <div
        className="proximamente-wrap"
        dangerouslySetInnerHTML={{ __html: proximamenteSvg }}
      />
    </div>
  );
}
