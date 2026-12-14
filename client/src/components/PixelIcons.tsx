import {
  ICON_SIZE, GOOGLE_GRID, GOOGLE_PALETTE, GITHUB_GRID, GITHUB_PALETTE, gridToRuns,
} from '@shared/pixelIcons';

type IconProps = { size?: number; className?: string };

function PixelArt({ grid, palette, size, className }: {
  grid: string[]; palette: Record<string, string>; size: number; className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${ICON_SIZE} ${ICON_SIZE}`}
      shapeRendering="crispEdges"
      aria-hidden
      className={className}
    >
      {gridToRuns(grid, palette).map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.color} />
      ))}
    </svg>
  );
}

/** Pixel-art Google "G" (16x16). */
export function GooglePixelIcon({ size = 24, className }: IconProps) {
  return <PixelArt grid={GOOGLE_GRID} palette={GOOGLE_PALETTE} size={size} className={className} />;
}

/** Pixel-art GitHub mark (16x16). Takes the surrounding text colour. */
export function GithubPixelIcon({ size = 24, className }: IconProps) {
  return <PixelArt grid={GITHUB_GRID} palette={GITHUB_PALETTE} size={size} className={className} />;
}
