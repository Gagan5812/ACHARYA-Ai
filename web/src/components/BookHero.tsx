"use client";

import { useEffect, useRef } from "react";
import { createBookScene } from "./bookScene";

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

export default function BookHero() {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const hint = useRef<HTMLParagraphElement>(null);
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    const progress = () => {
      const r = section.current!.getBoundingClientRect();
      const p = clamp01(-r.top / (r.height - innerHeight));
      // headline drifts away early; the page colour floods in at the end so the chat follows seamlessly
      copy.current!.style.opacity = hint.current!.style.opacity = nav.current!.style.opacity = String(1 - clamp01(p / 0.3));
      copy.current!.style.transform = `translateY(${-p * 120}px)`;
      paper.current!.style.opacity = String(clamp01((p - 0.78) / 0.22));
      return p;
    };
    try {
      return createBookScene(canvas.current!, progress, matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch {
      // no WebGL: the headline and chat still work, just without the 3D book
    }
  }, []);

  return (
    <section ref={section} className="relative h-[240vh] bg-night">
      <div className="sticky top-0 h-dvh overflow-hidden bg-[radial-gradient(ellipse_at_50%_75%,#33295e_0%,#1b1733_55%,#120f24_100%)]">
        <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden="true" />

        <nav ref={nav} className="relative flex items-center justify-between px-6 pt-6 sm:px-10">
          <span className="font-serif text-2xl font-semibold italic text-paper">acharya.ai</span>
          <a href="#chat" className="rounded-full border border-paper/40 px-5 py-2 text-sm text-paper transition hover:bg-paper/10 focus-visible:outline-2 focus-visible:outline-paper">
            Start learning
          </a>
        </nav>

        <div ref={copy} className="pointer-events-none relative mx-auto mt-[8vh] max-w-4xl px-6 text-center">
          <h1 className="text-balance font-serif text-5xl font-semibold leading-[0.95] text-paper sm:text-7xl lg:text-[5.5rem]">
            Learn anything, with a teacher who knows you
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-paper/75 sm:text-lg">
            Tell acharya.ai what you want to learn. It builds a path from what you already know and teaches you one concept at a time.
          </p>
        </div>

        <p ref={hint} className="absolute inset-x-0 bottom-6 text-center text-sm text-paper/60">Scroll to open the book</p>
        <div ref={paper} className="pointer-events-none absolute inset-0 bg-paper opacity-0" />
      </div>
    </section>
  );
}
