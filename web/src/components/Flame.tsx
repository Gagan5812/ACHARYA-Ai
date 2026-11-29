import { useId } from "react";

// Acharya's mark: a diya flame, the lamp of learning. `face` turns it into the mascot.
export default function Flame({ className = "", face = false }: { className?: string; face?: boolean }) {
  // unique ids: a gradient inside a hidden copy (the collapsed sidebar) would blank every other flame
  const id = useId();
  return (
    <svg viewBox="0 0 120 150" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}body`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a78bfa" />
          <stop offset="0.55" stopColor="#7c5cf0" />
          <stop offset="1" stopColor="#5b3fd6" />
        </linearGradient>
        <linearGradient id={`${id}glow`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="1" stopColor="#f9a8d4" />
        </linearGradient>
      </defs>
      <path
        d="M60 4C66 30 98 50 98 88a38 38 0 0 1-76 0c0-20 10-30 18-40 2 10 8 16 14 18C52 44 52 24 60 4Z"
        fill={`url(#${id}body)`}
      />
      <path d="M60 70c6 10 16 16 16 30a16 16 0 0 1-32 0c0-12 10-18 16-30Z" fill={`url(#${id}glow)`} opacity={face ? 0.35 : 0.9} />
      {face && (
        <g>
          <ellipse cx="45" cy="92" rx="9" ry="10" fill="#1e1438" />
          <ellipse cx="75" cy="92" rx="9" ry="10" fill="#1e1438" />
          <circle cx="48" cy="88" r="3" fill="#fff" />
          <circle cx="78" cy="88" r="3" fill="#fff" />
          <path d="M53 108q7 6 14 0" stroke="#1e1438" strokeWidth="3" strokeLinecap="round" fill="none" />
          <ellipse cx="36" cy="106" rx="6" ry="3.5" fill="#f9a8d4" opacity="0.7" />
          <ellipse cx="84" cy="106" rx="6" ry="3.5" fill="#f9a8d4" opacity="0.7" />
          {/* the diya (clay lamp) it sits in */}
          <path d="M14 122h92c-4 16-22 24-46 24s-42-8-46-24Z" fill="#f4a27a" />
          <path d="M14 122h92" stroke="#e07f5a" strokeWidth="4" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}
