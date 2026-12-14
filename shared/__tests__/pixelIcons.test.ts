import {
  ICON_SIZE, GOOGLE_GRID, GOOGLE_PALETTE, GITHUB_GRID, GITHUB_PALETTE, gridToRuns,
} from '../pixelIcons';

describe('pixel icons', () => {
  it.each([['google', GOOGLE_GRID], ['github', GITHUB_GRID]])('%s grid is a square 16x16', (_name, grid) => {
    expect(grid).toHaveLength(ICON_SIZE);
    for (const row of grid) expect(row).toHaveLength(ICON_SIZE);
  });

  it('only uses characters defined in the palette', () => {
    for (const row of GOOGLE_GRID) for (const ch of row) expect(ch === '.' || ch in GOOGLE_PALETTE).toBe(true);
    for (const row of GITHUB_GRID) for (const ch of row) expect(ch === '.' || ch in GITHUB_PALETTE).toBe(true);
  });

  it('draws all four Google colours', () => {
    const used = new Set(GOOGLE_GRID.join('').replace(/\./g, ''));
    expect([...used].sort()).toEqual(['B', 'G', 'R', 'Y']);
  });

  it('keeps the Google G open at the upper right and closed with a bar in the middle', () => {
    expect(GOOGLE_GRID[4][14]).toBe('.'); // opening above the bar
    expect(GOOGLE_GRID[7][15]).toBe('B'); // bar reaches the right edge
    expect(GOOGLE_GRID[7][3]).toBe('Y'); // left side is part of the ring
  });

  it('gives the GitHub mark two ears and a hollow between them', () => {
    expect(GITHUB_GRID[1][2]).toBe('#');
    expect(GITHUB_GRID[1][13]).toBe('#');
    expect(GITHUB_GRID[1][7]).toBe('.');
  });

  it('merges runs without losing or inventing pixels', () => {
    for (const [grid, palette] of [[GOOGLE_GRID, GOOGLE_PALETTE], [GITHUB_GRID, GITHUB_PALETTE]] as const) {
      const filled = grid.join('').replace(/\./g, '').length;
      const covered = gridToRuns(grid, palette).reduce((n, r) => n + r.w, 0);
      expect(covered).toBe(filled);
    }
  });
});
