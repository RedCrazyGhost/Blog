import { ref } from "vue";
import { defineStore } from "pinia";
import { fallbackGithubReadmeStats } from "@/service/githubProfile";
import { loadGithubStatsSnapshot } from "@/service/githubProfileSnapshot";
import type { GithubReadmeStats } from "@/types/githubProfile";
import { logger } from "@/utils/logger";

export const useGithubProfileStore = defineStore("GithubProfile", () => {
  const stats = ref<GithubReadmeStats | null>(null);
  const loading = ref(false);
  const loaded = ref(false);

  async function load() {
    if (loaded.value || loading.value) return;

    loading.value = true;
    try {
      stats.value =
        (await loadGithubStatsSnapshot()) ?? fallbackGithubReadmeStats();
      loaded.value = true;
    } catch (error) {
      logger.error("读取 GitHub 统计失败:", error);
      stats.value = fallbackGithubReadmeStats();
      loaded.value = true;
    } finally {
      loading.value = false;
    }
  }

  return { stats, loading, loaded, load };
});
