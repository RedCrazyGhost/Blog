<template>
  <div class="gh-stats" :class="isDark ? 'gh-stats--dark' : 'gh-stats--light'">
    <div v-if="!stats" class="gh-stats__grid" aria-hidden="true">
      <div class="gh-stats__card gh-stats__card--skeleton">
        <span v-for="i in 6" :key="i" class="gh-stats__bone" />
      </div>
      <div class="gh-stats__card gh-stats__card--skeleton">
        <span class="gh-stats__bone gh-stats__bone--bar" />
        <span v-for="i in 8" :key="i" class="gh-stats__bone" />
      </div>
    </div>

    <div v-else class="gh-stats__grid">
      <section class="gh-stats__card" aria-label="GitHub 统计">
        <div class="gh-stats__summary">
          <div class="gh-stats__rank" :title="rankTitle">
            <span class="gh-stats__rank-level">{{ stats.rank.level }}</span>
            <span class="gh-stats__rank-pct">{{ rankPercent }}</span>
          </div>
          <ul class="gh-stats__metrics">
            <li
              v-for="item in statItems"
              :key="item.label"
              class="gh-stats__metric"
              :title="item.title"
            >
              <font-awesome-icon :icon="item.icon" class="gh-stats__icon" />
              <span class="gh-stats__label">{{ item.label }}</span>
              <span class="gh-stats__value">{{ formatCount(item.value) }}</span>
            </li>
          </ul>
        </div>
        <div v-if="stats.topRepos.length" class="gh-stats__repos">
          <span class="gh-stats__repos-label">获星最多</span>
          <a
            v-for="repo in stats.topRepos"
            :key="repo.name"
            class="gh-stats__repo"
            :href="repo.url"
            target="_blank"
            rel="noopener noreferrer"
          >
            {{ repo.name }}
            <font-awesome-icon icon="fas fa-star" class="gh-stats__repo-star" />
            {{ formatCount(repo.stars) }}
          </a>
        </div>
      </section>

      <section class="gh-stats__card gh-stats__card--langs" aria-label="常用语言">
        <div class="gh-stats__bar" role="img" :aria-label="barLabel">
          <span
            v-for="lang in languageRows"
            :key="lang.name"
            class="gh-stats__bar-seg"
            :style="{ width: lang.width, backgroundColor: lang.color }"
            :title="`${lang.name} ${lang.percent}`"
          />
        </div>
        <ul class="gh-stats__langs" :style="langGridStyle">
          <li
            v-for="lang in languageRows"
            :key="lang.name"
            class="gh-stats__lang"
          >
            <span
              class="gh-stats__dot"
              :style="{ backgroundColor: lang.color }"
              aria-hidden="true"
            />
            <span class="gh-stats__lang-name">{{ lang.name }}</span>
            <span class="gh-stats__percent">{{ lang.percent }}</span>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useGithubProfileStore } from "@/stores/GithubProfile";
import { useThemeStore } from "@/stores/Theme";

const profile = useGithubProfileStore();
const theme = useThemeStore();

profile.load();

const isDark = computed(() => theme.GetThemeColor === "dark");
const stats = computed(() => profile.stats);

const statItems = computed(() => {
  const current = stats.value;
  if (!current) return [];
  return [
    { icon: "fas fa-star", label: "获星", value: current.stars },
    { icon: "fas fa-user-group", label: "关注者", value: current.followers },
    {
      icon: "fas fa-code-commit",
      label: "近一年",
      value: current.commits,
      title: "近一年公开提交",
    },
    {
      icon: "fas fa-clock-rotate-left",
      label: "全部提交",
      value: current.totalCommits,
      title: "全部公开提交",
    },
    {
      icon: "fas fa-code-pull-request",
      label: "拉取请求",
      value: current.pullRequests,
    },
    { icon: "fas fa-circle-dot", label: "问题", value: current.issues },
    {
      icon: "fas fa-book",
      label: "仓库",
      value: current.repos,
      title: "公开仓库",
    },
    {
      icon: "fas fa-code-fork",
      label: "Fork",
      value: current.forks,
      title: "仓库被他人 fork 的次数",
    },
  ];
});

const rankPercent = computed(() => {
  const percentile = stats.value?.rank.percentile;
  if (percentile == null) return "";
  return `前 ${Math.round(percentile)}%`;
});

const rankTitle = computed(() => {
  const rank = stats.value?.rank;
  if (!rank) return "";
  return `${rank.level}，${rankPercent.value}。未计入代码评审次数`;
});

const languageRows = computed(() => {
  const languages = stats.value?.languages ?? [];
  const total = languages.reduce((sum, lang) => sum + lang.bytes, 0);
  if (total <= 0) return [];
  return languages.map((lang) => {
    const ratio = lang.bytes / total;
    return {
      name: lang.name,
      color: lang.color,
      width: `${ratio * 100}%`,
      percent: `${(ratio * 100).toFixed(2)}%`,
    };
  });
});

const barLabel = computed(() =>
  languageRows.value.map((lang) => `${lang.name} ${lang.percent}`).join("，"),
);

const langGridStyle = computed(() => ({
  gridTemplateRows: `repeat(${Math.ceil(languageRows.value.length / 2)}, minmax(0, 1fr))`,
}));

function formatCount(value: number): string {
  return value.toLocaleString("zh-CN");
}
</script>

<style scoped>
.gh-stats {
  width: 100%;
}

.gh-stats--dark {
  --gh-border: rgba(255, 255, 255, 0.12);
  --gh-bg: rgba(255, 255, 255, 0.03);
  --gh-text: rgba(230, 237, 243, 0.92);
  --gh-muted: rgba(230, 237, 243, 0.62);
  --gh-bone: rgba(255, 255, 255, 0.08);
}

.gh-stats--light {
  --gh-border: rgba(0, 0, 0, 0.1);
  --gh-bg: rgba(0, 0, 0, 0.02);
  --gh-text: rgba(33, 37, 41, 0.92);
  --gh-muted: rgba(33, 37, 41, 0.62);
  --gh-bone: rgba(0, 0, 0, 0.06);
}

.gh-stats__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.75rem;
}

@media (min-width: 640px) {
  .gh-stats__grid {
    grid-template-columns: 1fr 1fr;
  }
}

.gh-stats__card {
  border: 2px solid var(--gh-border);
  border-radius: 0.75rem;
  background: var(--gh-bg);
  padding: 0.9rem 1rem;
  min-height: 9.5rem;
}

.gh-stats__summary {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.gh-stats__rank {
  width: 4.25rem;
  height: 4.25rem;
  border-radius: 999px;
  border: 2px solid var(--gh-border);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.gh-stats__rank-level {
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1;
  color: var(--gh-text);
}

.gh-stats__rank-pct {
  margin-top: 0.2rem;
  font-size: 0.625rem;
  line-height: 1;
  color: var(--gh-muted);
}

.gh-stats__metrics,
.gh-stats__langs {
  list-style: none;
  margin: 0;
  padding: 0;
}

.gh-stats__metrics {
  flex: 1;
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: 0.65rem;
  min-width: 0;
}

.gh-stats__metric,
.gh-stats__lang {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  min-width: 0;
  color: var(--gh-text);
  font-size: 0.8125rem;
  line-height: 1.7;
}

.gh-stats__icon {
  width: 0.9rem;
  color: var(--gh-muted);
  flex-shrink: 0;
}

.gh-stats__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gh-stats__lang-name {
  min-width: 0;
  white-space: nowrap;
}

.gh-stats__value,
.gh-stats__percent {
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.gh-stats__value {
  margin-left: auto;
  font-weight: 600;
}

.gh-stats__repos {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.65rem;
  margin-top: 0.7rem;
  padding-top: 0.6rem;
  border-top: 1px solid var(--gh-border);
}

.gh-stats__repos-label {
  font-size: 0.75rem;
  color: var(--gh-muted);
}

.gh-stats__repo {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  color: var(--gh-text);
  text-decoration: none;
}

.gh-stats__repo:hover {
  text-decoration: underline;
}

.gh-stats__repo-star {
  font-size: 0.65rem;
  color: var(--gh-muted);
}

.gh-stats__bar {
  display: flex;
  height: 0.5rem;
  gap: 2px;
  border-radius: 999px;
  overflow: hidden;
  margin-bottom: 0.75rem;
}

.gh-stats__bar-seg {
  height: 100%;
  min-width: 2px;
}

.gh-stats__card--langs {
  display: flex;
  flex-direction: column;
}

.gh-stats__langs {
  display: grid;
  grid-auto-flow: column;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  column-gap: 0.75rem;
  width: 100%;
}

.gh-stats__card--langs .gh-stats__langs {
  flex: 1;
}

.gh-stats__lang {
  width: 100%;
}

.gh-stats__dot {
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 999px;
  flex-shrink: 0;
}

.gh-stats__percent {
  margin-left: auto;
  min-width: 3.25rem;
  font-weight: 500;
  font-size: 0.75rem;
  color: var(--gh-muted);
  text-align: right;
}

.gh-stats__card--skeleton {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  justify-content: center;
}

.gh-stats__bone {
  display: block;
  height: 0.7rem;
  border-radius: 999px;
  background: var(--gh-bone);
  animation: gh-stats-pulse 1.4s ease-in-out infinite;
}

.gh-stats__bone--bar {
  height: 0.5rem;
  margin-bottom: 0.2rem;
}

@keyframes gh-stats-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
}
</style>
