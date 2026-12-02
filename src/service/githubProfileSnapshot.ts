import { config } from "@/config";
import type {
  GithubReadmeStats,
  GithubStatsSnapshotFile,
} from "@/types/githubProfile";
import { logger } from "@/utils/logger";

function localSnapshotUrl(): string {
  const base = import.meta.env.BASE_URL || "/";
  const path = config.githubProfile.snapshotPath.replace(/^\//, "");
  return `${base}${path}`;
}

function isStats(value: unknown): value is GithubReadmeStats {
  if (value == null || typeof value !== "object") return false;
  const stats = value as Partial<GithubReadmeStats>;
  return (
    typeof stats.stars === "number" &&
    typeof stats.commits === "number" &&
    Array.isArray(stats.languages) &&
    stats.rank != null &&
    typeof stats.rank.level === "string"
  );
}

async function fetchSnapshotFrom(
  url: string,
  cache: RequestCache,
): Promise<GithubReadmeStats | null> {
  const response = await fetch(url, { cache });
  if (!response.ok) return null;
  const data = (await response.json()) as GithubStatsSnapshotFile;
  if (!isStats(data?.stats)) return null;
  logger.log(`GitHub stats loaded (${data.generatedAt}) from ${url}`);
  return data.stats;
}

/** 优先远程 JSON（GitHub raw → jsDelivr），失败时回退本地文件。 */
export async function loadGithubStatsSnapshot(): Promise<GithubReadmeStats | null> {
  const candidates: Array<{ url: string; cache: RequestCache }> = [];

  if (config.githubProfile.remoteEnabled) {
    for (const url of config.githubProfile.remoteSnapshotUrls) {
      candidates.push({ url, cache: "no-store" });
    }
  }

  candidates.push({ url: localSnapshotUrl(), cache: "default" });

  for (const { url, cache } of candidates) {
    try {
      const stats = await fetchSnapshotFrom(url, cache);
      if (stats) return stats;
    } catch (error) {
      logger.warn(`GitHub stats fetch failed (${url}):`, error);
    }
  }

  logger.warn("GitHub stats unavailable from all sources");
  return null;
}
