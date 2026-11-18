import { ref } from "vue";
import { defineStore } from "pinia";
import { Cache } from "@/utils/cache";
import {
  fallbackGithubReadmeStats,
  fetchGithubReadmeStats,
} from "@/service/githubProfile";
import type { GithubReadmeStats } from "@/types/githubProfile";
import { logger } from "@/utils/logger";

const cache = new Cache<GithubReadmeStats>("github-readme-stats", 720);

export const useGithubProfileStore = defineStore("GithubProfile", () => {
  const stats = ref<GithubReadmeStats | null>(null);
  const loading = ref(false);
  const loaded = ref(false);

  async function load() {
    if (loaded.value || loading.value) return;

    const cached = cache.get("profile-v2");
    if (cached) {
      stats.value = cached;
      loaded.value = true;
      return;
    }

    loading.value = true;
    try {
      const fresh = await fetchGithubReadmeStats();
      stats.value = fresh;
      cache.set("profile-v2", fresh);
      loaded.value = true;
    } catch (error) {
      logger.error("获取 GitHub 统计失败:", error);
      stats.value = fallbackGithubReadmeStats();
      loaded.value = true;
    } finally {
      loading.value = false;
    }
  }

  return { stats, loading, loaded, load };
});
