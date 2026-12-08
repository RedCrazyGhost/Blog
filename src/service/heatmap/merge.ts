import { loadHeatmapSnapshot } from "@/service/heatmap/staticSnapshot";
import type { HeatmapFetchResult } from "@/types/heatmap";

export type { HeatmapFetchResult };

/** 先读本地热力图 JSON，失败再请求 GitHub Raw */
export async function fetchAndMergeHeatmap(): Promise<HeatmapFetchResult> {
  return loadHeatmapSnapshot();
}
