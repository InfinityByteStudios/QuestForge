import { useMemo, type ReactNode } from 'react';

/** Small deterministic PRNG so the sky looks the same on every render (no layout jumps). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MOUNTAINS_FAR =
  'M0,200 L0,120 L40,120 L40,100 L80,100 L80,70 L120,70 L120,50 L160,50 L160,80 L200,80 L200,110 L260,110 L260,90 L300,90 L300,60 L340,60 L340,40 L380,40 L380,70 L420,70 L420,100 L480,100 L480,120 L540,120 L540,90 L580,90 L580,60 L620,60 L620,80 L680,80 L680,110 L740,110 L740,130 L800,130 L800,100 L860,100 L860,70 L900,70 L900,50 L940,50 L940,80 L1000,80 L1000,110 L1060,110 L1060,130 L1120,130 L1120,90 L1160,90 L1160,70 L1200,70 L1200,200 Z';
const MOUNTAINS_NEAR =
  'M0,200 L0,150 L60,150 L60,130 L100,130 L100,110 L140,110 L140,130 L200,130 L200,150 L260,150 L260,125 L300,125 L300,105 L340,105 L340,125 L400,125 L400,150 L480,150 L480,135 L540,135 L540,115 L580,115 L580,135 L640,135 L640,155 L720,155 L720,130 L760,130 L760,110 L800,110 L800,130 L860,130 L860,150 L940,150 L940,125 L980,125 L980,105 L1020,105 L1020,125 L1080,125 L1080,150 L1200,150 L1200,200 Z';

/** One pixel-art pine, drawn on a 12x16 grid. */
function Pine({ x, h, shade }: { x: number; h: number; shade: string }) {
  const s = h / 16;
  return (
    <g transform={`translate(${x} ${200 - h}) scale(${s})`} fill={shade}>
      <rect x="5" y="0" width="2" height="2" />
      <rect x="4" y="2" width="4" height="2" />
      <rect x="3" y="4" width="6" height="2" />
      <rect x="2" y="6" width="8" height="2" />
      <rect x="3" y="8" width="6" height="2" />
      <rect x="1" y="10" width="10" height="2" />
      <rect x="0" y="12" width="12" height="2" />
      <rect x="5" y="14" width="2" height="2" fill="#2a1a10" />
    </g>
  );
}

function Cloud({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg
      viewBox="0 0 40 12" width="160" height="48" shapeRendering="crispEdges"
      className={className} style={style} aria-hidden
    >
      <g fill="#cfd6ff" opacity="0.28">
        <rect x="8" y="6" width="26" height="4" />
        <rect x="4" y="8" width="34" height="4" />
        <rect x="12" y="2" width="10" height="4" />
        <rect x="20" y="0" width="8" height="6" />
      </g>
    </svg>
  );
}

/**
 * Animated pixel-art dusk landscape used behind the home page, sign-in and
 * character select. Pure CSS animation; respects reduced-motion.
 */
export function TitleScene({ children }: { children: ReactNode }) {
  const stars = useMemo(() => {
    const r = rng(1337);
    return Array.from({ length: 70 }, (_, i) => ({
      left: r() * 100,
      top: r() * 55,
      size: r() > 0.85 ? 3 : 2,
      delay: r() * 4,
      dur: 2 + r() * 3,
      key: i,
    }));
  }, []);
  const flies = useMemo(() => {
    const r = rng(42);
    return Array.from({ length: 16 }, (_, i) => ({
      left: 3 + r() * 94,
      bottom: 4 + r() * 24,
      delay: r() * 8,
      dur: 6 + r() * 6,
      key: i,
    }));
  }, []);
  const pines = useMemo(() => {
    const r = rng(7);
    const out: Array<{ x: number; h: number; shade: string; key: number }> = [];
    for (let i = 0; i < 26; i++) {
      out.push({ x: i * 48 + r() * 20, h: 36 + r() * 36, shade: r() > 0.5 ? '#12341f' : '#0e2a19', key: i });
    }
    return out;
  }, []);

  return (
    <div className="relative min-h-screen overflow-hidden" data-testid="title-scene">
      {/* Sky */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, #080c24 0%, #141a4a 30%, #2c2a70 52%, #6a3f86 68%, #c2607a 82%, #f0996a 92%)',
        }}
      />

      {/* Stars */}
      <div className="absolute inset-0" aria-hidden>
        {stars.map(s => (
          <span
            key={s.key}
            className="qf-star absolute bg-white"
            style={{
              left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size,
              animationDelay: `${s.delay}s`, animationDuration: `${s.dur}s`,
            }}
          />
        ))}
      </div>

      {/* Moon (pixel disc built from stacked rects) */}
      <svg
        className="absolute right-[8%] top-[9%] w-16 h-16 sm:w-24 sm:h-24 qf-moon"
        viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden
      >
        <g fill="#fff6d0">
          <rect x="4" y="0" width="4" height="12" />
          <rect x="2" y="1" width="8" height="10" />
          <rect x="1" y="3" width="10" height="6" />
          <rect x="0" y="4" width="12" height="4" />
        </g>
        <g fill="#e6d9a6">
          <rect x="3" y="3" width="2" height="2" />
          <rect x="7" y="6" width="2" height="2" />
          <rect x="5" y="8" width="1" height="1" />
        </g>
      </svg>

      {/* Clouds */}
      <Cloud className="qf-cloud absolute top-[14%]" style={{ animationDuration: '90s', animationDelay: '-20s' }} />
      <Cloud className="qf-cloud absolute top-[28%]" style={{ animationDuration: '120s', animationDelay: '-70s', transform: 'scale(1.4)' }} />
      <Cloud className="qf-cloud absolute top-[6%]" style={{ animationDuration: '150s', animationDelay: '-110s' }} />

      {/* Landscape */}
      <svg
        className="absolute inset-x-0 bottom-0 w-full h-[42vh] min-h-[220px]"
        viewBox="0 0 1200 200" preserveAspectRatio="none" shapeRendering="crispEdges" aria-hidden
      >
        <path d={MOUNTAINS_FAR} fill="#3a2f6b" />
        <path d={MOUNTAINS_NEAR} fill="#241f55" />
      </svg>
      <svg
        className="absolute inset-x-0 bottom-0 w-full h-[26vh] min-h-[140px]"
        viewBox="0 0 1200 200" preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges" aria-hidden
      >
        <rect x="0" y="176" width="1200" height="24" fill="#0b2314" />
        {pines.map(p => <Pine key={p.key} x={p.x} h={p.h} shade={p.shade} />)}
        <rect x="0" y="188" width="1200" height="12" fill="#07170d" />
      </svg>

      {/* Fireflies */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden>
        {flies.map(f => (
          <span
            key={f.key}
            className="qf-firefly absolute"
            style={{ left: `${f.left}%`, bottom: `${f.bottom}%`, animationDelay: `${f.delay}s`, animationDuration: `${f.dur}s` }}
          />
        ))}
      </div>

      {/* Vignette keeps text readable */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 35%, rgba(0,0,0,0.45) 100%)' }}
      />

      <div className="relative z-10 min-h-screen">{children}</div>
    </div>
  );
}
