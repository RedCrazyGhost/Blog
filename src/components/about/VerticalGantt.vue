<template>
  <div class="vg" :class="isDark ? 'vg--dark' : 'vg--light'">
    <div class="vg__filters" role="tablist" aria-label="经历分类">
      <button
        v-for="option in filterOptions"
        :key="option.id"
        type="button"
        role="tab"
        class="vg__filter"
        :class="{ 'is-active': filter === option.id }"
        :aria-selected="filter === option.id"
        @click="filter = option.id"
      >
        <span
          v-if="option.lane"
          class="vg__lane-dot"
          :class="`is-${option.lane}`"
          aria-hidden="true"
        />
        {{ option.label }}
      </button>
    </div>

    <div v-if="layout.placed.length" class="vg__chart">
      <div class="vg__body" :style="{ height: `${layout.chartHeight}px` }">
        <div class="vg__axis" aria-hidden="true">
          <span class="vg__now" :style="{ top: `${layout.nowTop}px` }">现在</span>
          <span
            v-for="tick in layout.ticks"
            :key="tick.year"
            class="vg__year"
            :class="{ 'is-end': tick.edge === 'end' }"
            :style="{ top: `${tick.top}px` }"
          >
            {{ tick.year }}
          </span>
        </div>

        <div ref="lanesRef" class="vg__lanes">
          <div class="vg__canvas">
            <div class="vg__lines" aria-hidden="true">
              <div
                v-for="tick in layout.ticks"
                :key="`line-${tick.year}`"
                class="vg__year-line"
                :style="{ top: `${tick.top}px` }"
              />
            </div>
            <div
              class="vg__now-line"
              :style="{ top: `${layout.nowTop}px` }"
              aria-hidden="true"
            />

            <article
              v-for="place in layout.placed"
              :key="place.bar.key"
              class="vg__bar"
              :class="`vg__bar--${place.bar.lane}`"
              :style="{
                top: `${place.top}px`,
                left: `${place.left}px`,
                width: `${place.width}px`,
                height: `${place.height}px`,
              }"
              :aria-label="ariaLabel(place.bar)"
            >
              <h3 class="vg__bar-mark">{{ barMark(place.bar) }}</h3>
              <p class="vg__bar-range">{{ formatBarRange(place.bar) }}</p>
              <p v-if="place.bar.item.description" class="vg__bar-desc">
                {{ place.bar.item.description }}
              </p>
              <template v-if="place.bar.item.responsibilities?.length">
                <h4 class="vg__bar-label">
                  {{ detailLabels(place.bar.lane).responsibilities }}
                </h4>
                <ul class="vg__bar-list">
                  <li
                    v-for="(line, index) in place.bar.item.responsibilities"
                    :key="`r-${index}`"
                  >
                    {{ line }}
                  </li>
                </ul>
              </template>
              <template v-if="place.bar.item.deliverables?.length">
                <h4 class="vg__bar-label">
                  {{ detailLabels(place.bar.lane).deliverables }}
                </h4>
                <ul class="vg__bar-list">
                  <li
                    v-for="(line, index) in place.bar.item.deliverables"
                    :key="`d-${index}`"
                  >
                    {{ line }}
                  </li>
                </ul>
              </template>
            </article>
          </div>
        </div>
      </div>
    </div>

    <p v-else class="vg__empty">暂无经历数据</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useThemeStore } from "@/stores/Theme";
import type { TimelineItem, TimelineLane } from "@/types/timeline";
import {
  LANE_LABEL,
  barMark,
  detailLabels,
  formatBarRange,
  layoutGantt,
  type GanttBar,
  type GanttTextMetrics,
} from "@/utils/timeline/gantt";

const props = defineProps<{
  items: TimelineItem[];
}>();

type GanttFilter = "all" | TimelineLane;

const theme = useThemeStore();
const isDark = computed(() => theme.GetThemeColor === "dark");

const filter = ref<GanttFilter>("all");
const isNarrow = ref(false);
const lanesRef = ref<HTMLElement | null>(null);
const containerWidth = ref(860);
const metrics = ref<GanttTextMetrics>({ cjk: 12, ascii: 7 });

const visibleItems = computed(() =>
  props.items.filter(
    (item) => filter.value === "all" || item.lane === filter.value,
  ),
);

const layout = computed(() =>
  layoutGantt(visibleItems.value, {
    containerWidth: containerWidth.value,
    metrics: metrics.value,
  }),
);

const canvasMinWidth = computed(() => `${layout.value.contentWidth}px`);

const filterOptions = computed(() => {
  const options: { id: GanttFilter; label: string; lane?: TimelineLane }[] = [
    { id: "all", label: "全部" },
    { id: "work", label: "工作", lane: "work" },
    { id: "project", label: "项目", lane: "project" },
    { id: "education", label: "教育", lane: "education" },
  ];
  if (!isNarrow.value) return options;
  return options.filter((option) => option.id !== "all");
});

let mediaQuery: MediaQueryList | null = null;
let observer: ResizeObserver | null = null;

function readMetrics(el: HTMLElement) {
  const family = getComputedStyle(el).fontFamily;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return;
  context.font = `12px ${family}`;
  const cjk = context.measureText("国").width;
  const ascii = context.measureText("0").width;
  if (cjk > 0 && ascii > 0) metrics.value = { cjk, ascii };
}

function measure() {
  const el = lanesRef.value;
  if (!el) return;
  const next = Math.floor(el.clientWidth);
  if (next >= 168) containerWidth.value = next;
  readMetrics(el);
}

function onNarrowChange(event: MediaQueryListEvent | MediaQueryList) {
  isNarrow.value = event.matches;
  if (event.matches && filter.value === "all") filter.value = "work";
}

onMounted(() => {
  mediaQuery = window.matchMedia("(max-width: 640px)");
  onNarrowChange(mediaQuery);
  mediaQuery.addEventListener("change", onNarrowChange);
  measure();
  observer = new ResizeObserver(() => measure());
  if (lanesRef.value) observer.observe(lanesRef.value);
  void document.fonts?.ready.then(() => measure());
});

onUnmounted(() => {
  mediaQuery?.removeEventListener("change", onNarrowChange);
  observer?.disconnect();
});

function ariaLabel(bar: GanttBar): string {
  return `${bar.item.title}，${LANE_LABEL[bar.lane]}，${formatBarRange(bar)}`;
}
</script>

<style scoped>
.vg {
  --vg-axis-width: 3.25rem;
  --vg-work: #0f766e;
  --vg-project: #1d4ed8;
  --vg-education: #9a3412;
}

.vg--light {
  --vg-line: rgba(15, 23, 42, 0.1);
  --vg-text: #0f172a;
  --vg-muted: #64748b;
  --vg-card-bg: #fff;
  --vg-card-border: rgba(0, 0, 0, 0.1);
  --vg-chip-bg: rgba(0, 0, 0, 0.03);
  --vg-now: #e11d48;
}

.vg--dark {
  --vg-line: rgba(226, 232, 240, 0.14);
  --vg-text: #e2e8f0;
  --vg-muted: #94a3b8;
  --vg-card-bg: rgba(30, 41, 59, 0.92);
  --vg-card-border: rgba(255, 255, 255, 0.12);
  --vg-chip-bg: rgba(255, 255, 255, 0.06);
  --vg-now: #fb7185;
}

.vg__filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-bottom: 0.875rem;
}

.vg__filter {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  border: 1px solid var(--vg-card-border);
  background: var(--vg-chip-bg);
  color: var(--vg-text);
  border-radius: 999px;
  padding: 0.2rem 0.7rem;
  font-size: 0.8125rem;
  line-height: 1.4;
  cursor: pointer;
}

.vg__filter.is-active {
  background: var(--vg-text);
  border-color: var(--vg-text);
  color: var(--vg-card-bg);
}

.vg__lane-dot {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 999px;
}

.is-work {
  background: var(--vg-work);
}

.is-project {
  background: var(--vg-project);
}

.is-education {
  background: var(--vg-education);
}

.vg__chart {
  border: 2px solid var(--vg-card-border);
  border-radius: 0.75rem;
  background: var(--vg-card-bg);
  padding: 0.875rem 0.75rem 1rem 0.5rem;
}

.vg__body {
  display: grid;
  grid-template-columns: var(--vg-axis-width) minmax(0, 1fr);
}

.vg__axis {
  position: relative;
}

.vg__now,
.vg__year {
  position: absolute;
  right: 0.4rem;
  font-size: 0.6875rem;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--vg-muted);
}

.vg__now {
  transform: translateY(-50%);
  color: var(--vg-now);
  font-weight: 600;
}

.vg__year {
  transform: translateY(-50%);
}

.vg__year.is-end {
  transform: translateY(-100%);
}

.vg__lanes {
  position: relative;
  min-width: 0;
  height: 100%;
  overflow-x: auto;
}

.vg__canvas {
  position: relative;
  width: 100%;
  height: 100%;
  min-width: v-bind(canvasMinWidth);
}

.vg__lines,
.vg__now-line {
  position: absolute;
  left: 0;
  right: 0;
  pointer-events: none;
}

.vg__lines {
  inset: 0;
}

.vg__year-line {
  position: absolute;
  left: 0;
  right: 0;
  height: 1px;
  background: var(--vg-line);
}

.vg__now-line {
  height: 2px;
  background: var(--vg-now);
}

.vg__bar {
  position: absolute;
  z-index: 1;
  box-sizing: border-box;
  margin: 0;
  padding: 8px 10px 8px 12px;
  border: none;
  border-left: 3px solid transparent;
  border-radius: 6px;
  overflow: hidden;
  color: var(--vg-text);
}

.vg__bar--work {
  background: color-mix(in srgb, var(--vg-work) 14%, var(--vg-card-bg));
  border-left-color: var(--vg-work);
}

.vg__bar--project {
  background: color-mix(in srgb, var(--vg-project) 14%, var(--vg-card-bg));
  border-left-color: var(--vg-project);
}

.vg__bar--education {
  background: color-mix(in srgb, var(--vg-education) 16%, var(--vg-card-bg));
  border-left-color: var(--vg-education);
}

.vg__bar-mark {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.35;
}

.vg__bar-range {
  margin: 2px 0 0;
  font-size: 11px;
  line-height: 1.3;
  color: var(--vg-muted);
  font-variant-numeric: tabular-nums;
}

.vg__bar-desc {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 1.45;
}

.vg__bar-label {
  margin: 8px 0 0;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--vg-muted);
}

.vg__bar-list {
  margin: 2px 0 0;
  padding-left: 1rem;
  font-size: 12px;
  line-height: 1.45;
}

.vg__bar-list li + li {
  margin-top: 2px;
}

.vg__empty {
  margin: 0.75rem 0 0;
  font-size: 0.8125rem;
  color: var(--vg-muted);
}
</style>
