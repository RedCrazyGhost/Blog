<template>
  <div ref="contentRef" class="markdown-content" v-html="m.parseCurrentMarkdownHTML"></div>
</template>
<script setup lang="ts">
import { useMarkdownStore } from "@/stores/Markdown";
import { bindCodeBlockCopy } from "@/utils/markdown/codeBlockCopy";
import { renderMermaid } from "@/utils/markdown/mermaid";
import { watch, nextTick, onUnmounted, ref } from "vue";

const m = useMarkdownStore();
const contentRef = ref<HTMLElement | null>(null);
let unbindCopy: (() => void) | null = null;

function setupCodeCopy() {
  if (unbindCopy) {
    unbindCopy();
    unbindCopy = null;
  }
  if (contentRef.value) {
    unbindCopy = bindCodeBlockCopy(contentRef.value);
  }
}

async function renderContent() {
  await nextTick();
  setupCodeCopy();
  await renderMermaid(contentRef.value);
}

onUnmounted(() => {
  if (unbindCopy) {
    unbindCopy();
    unbindCopy = null;
  }
});

watch(
  () => m.parseCurrentMarkdownHTML,
  () => {
    void renderContent();
  },
  { immediate: true },
);
</script>
