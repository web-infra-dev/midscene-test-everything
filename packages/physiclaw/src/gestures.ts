export interface Point {
  x: number;
  y: number;
}
export interface ScreenSize {
  width: number;
  height: number;
}

function checkPoint(
  { x, y }: Point,
  { width, height }: ScreenSize,
  includeFarEdge = false,
) {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    x < 0 ||
    (includeFarEdge ? x > width : x >= width) ||
    y < 0 ||
    (includeFarEdge ? y > height : y >= height)
  ) {
    throw new Error(`Point (${x}, ${y}) outside ${width}×${height} screenshot`);
  }
}

export function pointToBox(point: Point, screen: ScreenSize) {
  checkPoint(point, screen);
  const { x, y } = point;
  return [
    Math.max(0, (x - 0.5) / screen.width),
    Math.max(0, (y - 0.5) / screen.height),
    Math.min(1, (x + 0.5) / screen.width),
    Math.min(1, (y + 0.5) / screen.height),
  ];
}

// Screen fractions and approximate stroke lengths (mm) from PhysiClaw's swipe tool.
const strokes = [
  ['s', 0.1, 10],
  ['m', 0.3, 20],
  ['l', 0.5, 40],
  ['xl', 0.75, 60],
  ['xxl', 0.9, 80],
] as const;

// PhysiClaw feed rates, converted from mm/min to mm/s.
const speeds = [
  ['slow', 50],
  ['medium', 100],
  ['fast', 10000 / 60],
] as const;

export function validateDuration(duration?: number) {
  if (duration !== undefined && (!Number.isFinite(duration) || duration <= 0))
    throw new Error('Gesture duration must be positive and finite');
}

export function swipeArgs(
  from: Point,
  to: Point,
  screen: ScreenSize,
  duration?: number,
) {
  const bbox = pointToBox(from, screen);
  validateDuration(duration);
  // Midscene clamps relative swipe endpoints to width/height, inclusively.
  checkPoint(to, screen, true);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) throw new Error('Swipe endpoints must differ');
  const horizontal = Math.abs(dx) > Math.abs(dy);
  const direction = horizontal
    ? dx > 0
      ? 'right'
      : 'left'
    : dy > 0
      ? 'down'
      : 'up';
  const distance = horizontal
    ? Math.abs(dx) / screen.width
    : Math.abs(dy) / screen.height;
  const [size, , millimeters] = strokes.reduce((best, stroke) =>
    Math.abs(stroke[1] - distance) < Math.abs(best[1] - distance)
      ? stroke
      : best,
  );
  const speed =
    duration === undefined
      ? 'medium'
      : speeds.reduce((best, candidate) => {
          const expectedMs = (mmPerSecond: number) =>
            (millimeters * 1000) / mmPerSecond;
          return Math.abs(expectedMs(candidate[1]) - duration) <
            Math.abs(expectedMs(best[1]) - duration)
            ? candidate
            : best;
        })[0];
  return { bbox, direction, size, speed };
}
