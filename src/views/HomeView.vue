<template>
  <div>
    <LoadingView
      v-if="m.GetMarkdowns.length === 0 && github.loading"
    />
    <div
      v-else-if="m.GetMarkdowns.length === 0 && github.error"
      class="max-w-5xl mx-auto px-4 py-16 text-center"
    >
      <p class="text-gray-600 dark:text-gray-400 mb-4">{{ github.error }}</p>
      <button
        type="button"
        class="px-4 py-2 rounded-md bg-gray-800 text-white dark:bg-gray-200 dark:text-gray-900 hover:opacity-90 transition-opacity"
        @click="handleRetry"
      >
        重试
      </button>
    </div>
    <div
      v-else-if="m.GetMarkdowns.length === 0"
      class="max-w-5xl mx-auto px-4 py-16 text-center text-gray-600 dark:text-gray-400"
    >
      暂无文章
    </div>
    <template v-else>
      <div class="max-w-5xl mx-auto px-4">
        <MiniMarkdown
          v-for="item in m.GetMarkdowns"
          :key="item.title"
          :markdown="item"
        />
      </div>
      <div
        v-if="github.loading"
        class="max-w-5xl mx-auto px-4 py-6 text-center text-gray-500 dark:text-gray-400 text-sm"
      >
        加载中…
      </div>
      <div
        v-else-if="!github.hasMore"
        class="max-w-5xl mx-auto px-4 py-6 text-center text-gray-500 dark:text-gray-400 text-sm"
      >
        没有更多了
      </div>
      <div ref="loadMoreRef" class="h-px" aria-hidden="true"></div>
    </template>
  </div>
</template>

<script setup lang="ts">
import MiniMarkdown from "@/components/markdown/MiniMarkdown.vue";
import { useGithubStore } from "@/stores/Github";
import { useMarkdownStore } from "@/stores/Markdown";
import { nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import LoadingView from "@/views/LoadingView.vue";

const m = useMarkdownStore();
const github = useGithubStore();

const loadMoreRef = ref<HTMLElement | null>(null);
let observer: IntersectionObserver | null = null;
let sentinelVisible = false;
let pending = false;

function requestNextPage() {
  if (
    pending ||
    github.loading ||
    !github.hasMore ||
    m.GetMarkdowns.length === 0
  ) {
    return;
  }
  pending = true;
  void github.GetIssues(github.currentPage + 1).finally(() => {
    pending = false;
  });
}

function onIntersect(entries: IntersectionObserverEntry[]) {
  sentinelVisible = entries.some((entry) => entry.isIntersecting);
  if (sentinelVisible) requestNextPage();
}

function attachObserver(el: HTMLElement | null) {
  observer?.disconnect();
  observer = null;
  if (!el || typeof IntersectionObserver === "undefined") return;
  observer = new IntersectionObserver(onIntersect, { rootMargin: "500px" });
  observer.observe(el);
}

function handleRetry() {
  github.clearError();
  github.GetIssues(1, 10, true);
}

onMounted(async () => {
  if (m.GetMarkdowns.length === 0) {
    await github.GetIssues(1);
  }
  await nextTick();
  attachObserver(loadMoreRef.value);
});

watch(loadMoreRef, (el) => attachObserver(el));

watch(
  () => github.loading,
  (loading) => {
    if (!loading && sentinelVisible) requestNextPage();
  },
);

onUnmounted(() => {
  observer?.disconnect();
  observer = null;
});
</script>
