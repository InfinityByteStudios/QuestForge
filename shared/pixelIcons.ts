// Pixel-art logos as character grids. Pure data so they can be tested and rendered anywhere.
// '.' is transparent; every other character is looked up in the icon's palette.

export const ICON_SIZE = 16;

export const GOOGLE_PALETTE: Record<string, string> = {
  R: '#EA4335',
  Y: '#FBBC05',
  G: '#34A853',
  B: '#4285F4',
};

/** Hand-drawn 16x16 Google "G": R=red, Y=yellow, G=green, B=blue. */
export const GOOGLE_GRID: string[] = [
  '.....RRRRRR.....',
  '...RRRRRRRRRR...',
  '..RRRRRRRRRRRR..',
  '.RRRRR....RRRR..',
  '.RRRY......RR...',
  'YYYY............',
  'YYYY....BBBBBBBB',
  'YYYY....BBBBBBBB',
  'YYYY........BBBB',
  'YYYY........BBBB',
  '.YYYY......BBBB.',
  '.YYYGG.....BBB..',
  '..GGGGGGGGGGBB..',
  '..GGGGGGGGGGG...',
  '...GGGGGGGGG....',
  '.....GGGGGG.....',
];

/** The GitHub mark: a round head with two ears and a tail curl. Drawn in a single colour. */
export const GITHUB_GRID: string[] = [
  '................',
  '..##........##..',
  '..###......###..',
  '..############..',
  '.##############.',
  '.##############.',
  '.##############.',
  '.##############.',
  '.##############.',
  '..############..',
  '..############..',
  '...####..####...',
  '...###....###...',
  '..###......###..',
  '................',
  '................',
];

export const GITHUB_PALETTE: Record<string, string> = { '#': 'currentColor' };

export interface PixelRun { x: number; y: number; w: number; color: string }

/** Merges horizontal runs of the same colour so the SVG stays small. */
export function gridToRuns(grid: string[], palette: Record<string, string>): PixelRun[] {
  const runs: PixelRun[] = [];
  grid.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) { x++; continue; }
      let w = 1;
      while (x + w < row.length && row[x + w] === ch) w++;
      runs.push({ x, y, w, color: palette[ch] });
      x += w;
    }
  });
  return runs;
}
