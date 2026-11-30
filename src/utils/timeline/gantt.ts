import type { TimelineItem, TimelineLane } from "@/types/timeline";

const YEAR_MONTH = /^(\d{4})-(\d{2})$/;

export const LANE_LABEL: Record<TimelineLane, string> = {
  work: "工作",
  project: "项目",
  education: "教育",
};

export interface GanttBar {
  key: string;
  item: TimelineItem;
  lane: TimelineLane;
  startIndex: number;
  endIndex: number;
  ongoing: boolean;
}

export interface YearTick {
  year: number;
  top: number;
  edge: "center" | "end";
}

export interface PlacedGanttBar {
  bar: GanttBar;
  top: number;
  height: number;
  left: number;
  width: number;
}

export interface GanttTextMetrics {
  /** 12px 下单个汉字宽度 */
  cjk: number;
  /** 12px 下单个西文字符宽度 */
  ascii: number;
}

export interface GanttLayout {
  chartHeight: number;
  contentWidth: number;
  nowTop: number;
  ticks: YearTick[];
  placed: PlacedGanttBar[];
}

const GAP_MONTH = 6;
const BASE_MONTH = 10;
const GAP_X = 8;
const BOX_GAP_Y = 4;
const MIN_WIDTH = 168;
const H_PAD = 25;
const V_PAD = 16;

export function parseYearMonth(value: string): number | null {
  const matched = YEAR_MONTH.exec(value);
  if (!matched) return null;
  const year = Number(matched[1]);
  const month = Number(matched[2]);
  if (month < 1 || month > 12) return null;
  return year * 12 + (month - 1);
}

export function currentYearMonth(now = new Date()): number {
  return now.getFullYear() * 12 + now.getMonth();
}

export function formatYearMonthLabel(index: number): string {
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${year}.${String(month).padStart(2, "0")}`;
}

export function formatBarRange(bar: GanttBar): string {
  const start = formatYearMonthLabel(bar.startIndex);
  const end = bar.ongoing ? "至今" : formatYearMonthLabel(bar.endIndex);
  return `${start} — ${end}`;
}

export function barMark(bar: GanttBar): string {
  return bar.item.mark || bar.item.title;
}

export function detailLabels(lane: TimelineLane): {
  responsibilities: string;
  deliverables: string;
} {
  if (lane === "project") {
    return { responsibilities: "项目职责", deliverables: "项目亮点" };
  }
  if (lane === "education") {
    return { responsibilities: "在校经历", deliverables: "荣誉" };
  }
  return { responsibilities: "工作职责", deliverables: "工作产出" };
}

interface TextBlock {
  text: string;
  fontPx: number;
  linePx: number;
  marginTop: number;
  inset: number;
}

function textBlocks(bar: GanttBar): TextBlock[] {
  const labels = detailLabels(bar.lane);
  const blocks: TextBlock[] = [
    {
      text: barMark(bar),
      fontPx: 13,
      linePx: 17.55,
      marginTop: 0,
      inset: 0,
    },
    {
      text: formatBarRange(bar),
      fontPx: 11,
      linePx: 14.3,
      marginTop: 2,
      inset: 0,
    },
  ];
  if (bar.item.description) {
    blocks.push({
      text: bar.item.description,
      fontPx: 12,
      linePx: 17.4,
      marginTop: 6,
      inset: 0,
    });
  }
  const lists: Array<[string, string[] | undefined]> = [
    [labels.responsibilities, bar.item.responsibilities],
    [labels.deliverables, bar.item.deliverables],
  ];
  for (const [label, lines] of lists) {
    if (!lines?.length) continue;
    blocks.push({
      text: label,
      fontPx: 11,
      linePx: 14.3,
      marginTop: 8,
      inset: 0,
    });
    lines.forEach((line, index) => {
      blocks.push({
        text: line,
        fontPx: 12,
        linePx: 17.4,
        marginTop: index === 0 ? 2 : 2,
        inset: 16,
      });
    });
  }
  return blocks;
}

function lineCount(
  text: string,
  innerWidth: number,
  fontPx: number,
  metrics: GanttTextMetrics,
): number {
  if (!text || innerWidth <= 0) return 1;
  const scale = fontPx / 12;
  let width = 0;
  for (const ch of text) {
    width +=
      (ch.charCodeAt(0) > 255 ? metrics.cjk : metrics.ascii) * scale;
  }
  return Math.max(1, Math.ceil(width / innerWidth));
}

/** 边框盒内部可用宽度下，文字块的高度（含上下内边距） */
export function textBlockHeight(
  bar: GanttBar,
  innerWidth: number,
  metrics: GanttTextMetrics,
): number {
  let height = V_PAD;
  for (const block of textBlocks(bar)) {
    const inner = Math.max(innerWidth - block.inset, 8);
    const lines = lineCount(block.text, inner, block.fontPx, metrics);
    height += block.marginTop + lines * block.linePx;
  }
  return Math.ceil(height * 1.1);
}

function neededWidth(
  bar: GanttBar,
  usableHeight: number,
  maxWidth: number,
  metrics: GanttTextMetrics,
): number {
  const maxInner = Math.max(maxWidth - H_PAD, 8);
  if (textBlockHeight(bar, maxInner, metrics) > usableHeight) return maxWidth;
  let lo = Math.min(MIN_WIDTH, maxWidth);
  let hi = maxWidth;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    const inner = Math.max(mid - H_PAD, 8);
    if (textBlockHeight(bar, inner, metrics) <= usableHeight) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

function rangesOverlap(a: GanttBar, b: GanttBar): boolean {
  return a.startIndex <= b.endIndex && b.startIndex <= a.endIndex;
}

function monthSpan(bar: GanttBar): number {
  return bar.endIndex - bar.startIndex + 1;
}

function packLeft(
  items: Array<Omit<PlacedGanttBar, "left">>,
): PlacedGanttBar[] {
  const sorted = [...items].sort((a, b) => {
    const span = monthSpan(b.bar) - monthSpan(a.bar);
    if (span !== 0) return span;
    return a.bar.startIndex - b.bar.startIndex;
  });
  const placed: PlacedGanttBar[] = [];
  for (const item of sorted) {
    let left = 0;
    for (const other of placed) {
      if (!rangesOverlap(other.bar, item.bar)) continue;
      left = Math.max(left, other.left + other.width + GAP_X);
    }
    placed.push({ ...item, left });
  }
  return placed;
}

interface Scale {
  rangeStart: number;
  rangeEnd: number;
  heights: number[];
}

function monthOffset(scale: Scale, month: number): number {
  return month - scale.rangeStart;
}

function topOfMonth(scale: Scale, month: number): number {
  let top = 0;
  for (let m = scale.rangeEnd; m > month; m -= 1) {
    top += scale.heights[monthOffset(scale, m)];
  }
  return top;
}

function barSpanHeight(scale: Scale, bar: GanttBar): number {
  let height = 0;
  for (let m = bar.startIndex; m <= bar.endIndex; m += 1) {
    height += scale.heights[monthOffset(scale, m)];
  }
  return height;
}

function chartHeightOf(scale: Scale): number {
  return scale.heights.reduce((sum, height) => sum + height, 0);
}

function growMonths(scale: Scale, bar: GanttBar, extra: number) {
  const months = bar.endIndex - bar.startIndex + 1;
  const add = Math.max(1, Math.ceil(extra / months));
  for (let m = bar.startIndex; m <= bar.endIndex; m += 1) {
    scale.heights[monthOffset(scale, m)] += add;
  }
}

function growUntilTextFits(
  scale: Scale,
  bars: GanttBar[],
  containerWidth: number,
  metrics: GanttTextMetrics,
) {
  const inner = Math.max(containerWidth - H_PAD, 8);
  for (let guard = 0; guard < 16; guard += 1) {
    let grew = false;
    for (const bar of bars) {
      const usable = Math.max(barSpanHeight(scale, bar) - BOX_GAP_Y, 1);
      const need = textBlockHeight(bar, inner, metrics);
      if (need > usable) {
        growMonths(scale, bar, need - usable);
        grew = true;
      }
    }
    if (!grew) return;
  }
}

function bumpWidestMonth(
  scale: Scale,
  placed: PlacedGanttBar[],
) {
  let worstMonth = scale.rangeStart;
  let worstLoad = -1;
  for (let month = scale.rangeStart; month <= scale.rangeEnd; month += 1) {
    const covering = placed.filter(
      (item) =>
        item.bar.startIndex <= month && item.bar.endIndex >= month,
    );
    if (covering.length === 0) continue;
    const load =
      covering.reduce((sum, item) => sum + item.width, 0) +
      (covering.length - 1) * GAP_X;
    if (load > worstLoad) {
      worstLoad = load;
      worstMonth = month;
    }
  }
  const covering = placed.filter(
    (item) =>
      item.bar.startIndex <= worstMonth && item.bar.endIndex >= worstMonth,
  );
  if (covering.length === 0) return;
  const victim = covering.reduce((widest, item) =>
    item.width > widest.width ? item : widest,
  );
  growMonths(scale, victim.bar, 8);
}

function prepareBars(items: TimelineItem[], today: number): GanttBar[] {
  const prepared: GanttBar[] = [];
  items.forEach((item, index) => {
    if (!item.lane || !item.startDate) return;
    const startIndex = parseYearMonth(item.startDate);
    if (startIndex == null) return;
    const ongoing = !item.endDate || item.endDate === "至今";
    const parsedEnd = ongoing ? today : parseYearMonth(item.endDate!);
    if (parsedEnd == null || parsedEnd < startIndex) return;
    prepared.push({
      key: `${item.lane}-${item.startDate}-${index}`,
      item,
      lane: item.lane,
      startIndex,
      endIndex: parsedEnd,
      ongoing,
    });
  });
  return prepared;
}

function buildScale(bars: GanttBar[], today: number): Scale {
  const rangeStart =
    bars.length > 0
      ? Math.min(...bars.map((bar) => bar.startIndex))
      : today;
  const rangeEnd = Math.max(
    today,
    ...bars.map((bar) => bar.endIndex),
    rangeStart,
  );
  const heights = Array.from(
    { length: rangeEnd - rangeStart + 1 },
    () => GAP_MONTH,
  );
  for (const bar of bars) {
    for (let month = bar.startIndex; month <= bar.endIndex; month += 1) {
      const index = month - rangeStart;
      heights[index] = Math.max(heights[index], BASE_MONTH);
    }
  }
  return { rangeStart, rangeEnd, heights };
}

function buildTicks(scale: Scale, nowTop: number): YearTick[] {
  const height = chartHeightOf(scale);
  const ticks: YearTick[] = [];
  const startYear = Math.floor(scale.rangeStart / 12);
  const endYear = Math.floor(scale.rangeEnd / 12);
  for (let year = endYear; year >= startYear; year -= 1) {
    const january = year * 12;
    const marker = Math.min(Math.max(january, scale.rangeStart), scale.rangeEnd);
    const top = topOfMonth(scale, marker);
    if (Math.abs(top - nowTop) < 12) continue;
    const previous = ticks[ticks.length - 1];
    if (previous && top - previous.top < 18) continue;
    ticks.push({
      year,
      top,
      edge: top > height - 16 ? "end" : "center",
    });
  }
  return ticks;
}

export function layoutGantt(
  items: TimelineItem[],
  options: {
    now?: Date;
    containerWidth: number;
    metrics: GanttTextMetrics;
  },
): GanttLayout {
  const today = currentYearMonth(options.now ?? new Date());
  const containerWidth = Math.max(options.containerWidth, MIN_WIDTH);
  const bars = prepareBars(items, today);
  const scale = buildScale(bars, today);
  const metrics = options.metrics;

  let placed: PlacedGanttBar[] = [];
  for (let pass = 0; pass < 48; pass += 1) {
    growUntilTextFits(scale, bars, containerWidth, metrics);
    const sized = bars.map((bar) => {
      const span = barSpanHeight(scale, bar);
      const height = Math.max(span - BOX_GAP_Y, 1);
      const top = topOfMonth(scale, bar.endIndex) + 2;
      return {
        bar,
        top,
        height,
        width: neededWidth(bar, height, containerWidth, metrics),
      };
    });
    placed = packLeft(sized);
    const contentWidth = placed.reduce(
      (max, item) => Math.max(max, item.left + item.width),
      0,
    );
    if (contentWidth <= containerWidth + 1) break;
    bumpWidestMonth(scale, placed);
  }

  const contentWidth = placed.reduce(
    (max, item) => Math.max(max, item.left + item.width),
    0,
  );
  const nowMonth = Math.min(Math.max(today, scale.rangeStart), scale.rangeEnd);
  const nowTop = topOfMonth(scale, nowMonth);

  return {
    chartHeight: Math.max(chartHeightOf(scale), 1),
    contentWidth,
    nowTop,
    ticks: buildTicks(scale, nowTop),
    placed,
  };
}
