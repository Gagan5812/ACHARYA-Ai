"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Mermaid } from "mermaid";
import { toMermaid, type Diagram as DiagramData } from "@/lib/lesson";

const INK = "#26306b";
const PAPER = "#f6eedf";

// Mermaid is large, so it loads only once a diagram is on the page.
let loading: Promise<Mermaid> | undefined;
function loadMermaid() {
  return (loading ??= import("mermaid").then(({ default: mermaid }) => {
    const hand = getComputedStyle(document.documentElement).getPropertyValue("--font-caveat");
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      look: "handDrawn", // wobbly pen strokes
      handDrawnSeed: 7, // same wobble every time a chat is reopened
      theme: "base",
      fontFamily: hand,
      themeVariables: {
        fontFamily: hand,
        fontSize: "22px",
        primaryColor: PAPER,
        primaryBorderColor: INK,
        primaryTextColor: INK,
        lineColor: INK,
        edgeLabelBackground: PAPER,
      },
    });
    return mermaid;
  }));
}

/** A diagram that looks drawn in pen. `drawAfter` (ms) lets the text finish writing before the pen starts. */
export default function Diagram({ data, animate, drawAfter }: { data: DiagramData; animate: boolean; drawAfter: number }) {
  const box = useRef<HTMLDivElement>(null);
  const id = "diagram" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadMermaid()
      .then((mermaid) => mermaid.render(id, toMermaid(data)))
      .then(({ svg }) => {
        if (cancelled || !box.current) return;
        box.current.innerHTML = svg;
        if (!animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        // trace every stroke like a pen, then let the words appear
        box.current.querySelectorAll<SVGPathElement>("path").forEach((p) => {
          p.setAttribute("pathLength", "1");
          p.style.strokeDasharray = "1";
          p.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 1400, delay: drawAfter, easing: "ease-in-out", fill: "both" });
        });
        box.current.querySelectorAll(".nodeLabel, .edgeLabel, marker").forEach((el) =>
          el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: drawAfter + 1000, fill: "both" }),
        );
      })
      .catch(() => !cancelled && setFailed(true)); // a diagram that can't be drawn is left out; the text still teaches
    return () => {
      cancelled = true;
    };
  }, [data, animate, drawAfter, id]);

  if (failed) return null;
  return <div ref={box} role="img" aria-label={`Diagram: ${data.nodes.map((n) => n.label).join(", ")}`} className="mx-auto w-full max-w-sm [&_svg]:h-auto" />;
}
