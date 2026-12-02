<template>
  <div>
    <div class="max-w-5xl mx-auto px-4">
      <Markdown :id="r.params.id" />
      <nav
        v-if="github.issueIndexReady"
        class="mt-8 mb-10 grid grid-cols-1 gap-4 sm:grid-cols-2"
        aria-label="文章导航"
      >
        <router-link
          v-if="prevIssue"
          :to="'/markdown/' + prevIssue.number"
          :class="linkClass"
        >
          <span class="block text-xs text-gray-500 dark:text-gray-400"
            >上一篇</span
          >
          <span class="mt-1 block font-medium line-clamp-2">{{
            prevIssue.title
          }}</span>
        </router-link>
        <div v-else :class="emptyClass" aria-disabled="true">
          <span class="block text-xs text-gray-400 dark:text-gray-500"
            >上一篇</span
          >
          <span
            class="mt-1 block font-medium text-gray-400 dark:text-gray-500"
            >没有啦！～</span
          >
        </div>
        <router-link
          v-if="nextIssue"
          :to="'/markdown/' + nextIssue.number"
          :class="[linkClass, 'sm:text-right']"
        >
          <span class="block text-xs text-gray-500 dark:text-gray-400"
            >下一篇</span
          >
          <span class="mt-1 block font-medium line-clamp-2">{{
            nextIssue.title
          }}</span>
        </router-link>
        <div v-else :class="[emptyClass, 'sm:text-right']" aria-disabled="true">
          <span class="block text-xs text-gray-400 dark:text-gray-500"
            >下一篇</span
          >
          <span
            class="mt-1 block font-medium text-gray-400 dark:text-gray-500"
            >没有啦！～</span
          >
        </div>
      </nav>
    </div>
  </div>
</template>
<script setup lang="ts">
import Markdown from "@/components/markdown/Markdown.vue";
import { useRoute } from "vue-router";
import { useGithubStore } from "@/stores/Github";
import { useThemeStore } from "@/stores/Theme";
import { computed, watch } from "vue";

const github = useGithubStore();
const theme = useThemeStore();
const r = useRoute();

const cardClass = computed(() => [
  "block rounded-lg border px-4 py-3 shadow-md",
  theme.GetThemeColor === "light"
    ? "bg-white border-gray-200"
    : "bg-gray-800 border-white/10",
]);

const linkClass = computed(() => [
  cardClass.value,
  "no-underline transition-opacity hover:opacity-80",
  theme.GetThemeStyle,
]);

const emptyClass = computed(() => [
  cardClass.value,
  "cursor-default",
  theme.GetThemeColor === "light" ? "bg-light" : "bg-dark",
]);

const neighbors = computed(() => github.adjacentIssues(Number(r.params.id)));
const prevIssue = computed(() => neighbors.value.prev);
const nextIssue = computed(() => neighbors.value.next);

watch(
  () => r.params.id,
  (id) => {
    const numberId = Number(id);
    if (!Number.isFinite(numberId) || numberId <= 0) return;
    void github.GetIssue(numberId);
    void github.ensureIssueIndex();
    window.scrollTo({ top: 0 });
  },
  { immediate: true },
);
</script>
