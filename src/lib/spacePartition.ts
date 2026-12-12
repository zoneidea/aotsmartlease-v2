const half = 1 / 2;
const third = 1 / 3;
type Cell = readonly [left: number, top: number, right: number, bottom: number];

export const splitLayouts = {
  columns: { label: "2 columns", cells: [[0, 0, half, 1], [half, 0, 1, 1]] },
  rows: { label: "2 rows", cells: [[0, 0, 1, half], [0, half, 1, 1]] },
  thirds: { label: "3 columns", cells: [[0, 0, third, 1], [third, 0, 2 * third, 1], [2 * third, 0, 1, 1]] },
  grid: { label: "2 × 2 grid", cells: [[0, 0, half, half], [half, 0, 1, half], [0, half, half, 1], [half, half, 1, 1]] },
  topThree: { label: "3 top · 1 bottom", cells: [[0, 0, third, half], [third, 0, 2 * third, half], [2 * third, 0, 1, half], [0, half, 1, 1]] },
} as const satisfies Record<string, { label: string; cells: readonly Cell[] }>;

export type SplitLayout = keyof typeof splitLayouts;
