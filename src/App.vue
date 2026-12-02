<template>
  <div
    :class="'w-full ' + theme.GetThemeStyle"
    :style="{ fontFamily: font.GetUseFont }"
  >
    <TopNav />

    <RouterView
      id=" router-view"
      style="min-height: calc(100vh - 9.75rem); overflow: hidden"
    />

    <BottomNav />
  </div>
</template>
<script setup lang="ts">
import { onMounted } from "vue";
import { RouterView } from "vue-router";
import TopNav from "@/components/layout/TopNav.vue";
import BottomNav from "@/components/layout/BottomNav.vue";
import { useFontStore } from "@/stores/Font";
import { useThemeStore } from "@/stores/Theme";

const theme = useThemeStore();
const font = useFontStore();
font.LoadFont();

// 确保主题在组件挂载时正确初始化
onMounted(() => {
  // Theme store 会在初始化时设置 dark class，这里确保同步
  const htmlElement = document.documentElement;
  if (theme.GetThemeColor === "dark") {
    htmlElement.classList.add("dark");
  } else {
    htmlElement.classList.remove("dark");
  }
});
</script>
<style>
pre[class*="language-"]::before {
  content: "";
  position: absolute;
  top: 9px;
  left: 15px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #fc625d;
  box-shadow:
    20px 0 #fdbc40,
    40px 0 #35cd4b;
  z-index: 1;
}

.code-block {
  position: relative;
}

.code-copy-btn {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  z-index: 2;
  padding: 0.2rem 0.5rem;
  font-size: 0.75rem;
  line-height: 1.25;
  border: 1px solid rgba(0, 0, 0, 0.12);
  border-radius: 0.25rem;
  background: rgba(255, 255, 255, 0.9);
  color: #24292f;
  cursor: pointer;
  transition: opacity 0.15s ease;
}

.code-copy-btn:hover {
  opacity: 0.85;
}

.dark .code-copy-btn {
  border-color: rgba(255, 255, 255, 0.2);
  background: rgba(45, 51, 59, 0.95);
  color: #e6edf3;
}

pre[class*="language-"] {
  position: relative;
  padding: 2rem 1rem 16px 1rem;
  border-radius: 0.25rem;
  background-color: #f6f8fa;
}

.bg-dark pre[class*="language-"] {
  background-color: #2d333b;
}

.bg-light {
  background-color: #fff !important;
}

.bg-dark {
  background-color: #212529 !important;
}

.text-light {
  color: #f8f9fa !important;
}

.text-dark {
  color: #212529 !important;
}

.markdown-content thead {
  border-bottom: 2px #000 solid;
}

.bg-dark .markdown-content thead {
  border-bottom: 2px #fff solid;
}

.bd-callout {
  padding: 1.25rem;
  margin-top: 1.25rem;
  margin-bottom: 1.25rem;
  border: 1px solid #e9ecef;
  border-left-width: 0.25rem;
  border-radius: 0.25rem;
  border-left-color: #5bc0de;
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  min-height: fit-content;
}

.bg-dark .bd-callout {
  border-left-color: #f0ad4e;
}

.bd-callout + .bd-callout {
  margin-top: -0.25rem;
}

.bd-callout > p {
  margin: 0 !important;
  margin-bottom: 0 !important;
  display: inline;
  line-height: 1.5;
}

.bd-callout > p + p::before {
  content: " ";
}

a {
  text-decoration: none;
}

.markdown-content {
  line-height: 1.6;
}

.markdown-content h1 {
  font-size: 2rem;
  font-weight: 600;
  margin-top: 1.5rem;
  margin-bottom: 1rem;
  line-height: 1.25;
}

.markdown-content h2 {
  font-size: 1.5rem;
  font-weight: 600;
  margin-top: 1.5rem;
  margin-bottom: 1rem;
  line-height: 1.25;
}

.markdown-content h3 {
  font-size: 1.25rem;
  font-weight: 600;
  margin-top: 1.25rem;
  margin-bottom: 0.75rem;
  line-height: 1.25;
}

.markdown-content h4 {
  font-size: 1.125rem;
  font-weight: 600;
  margin-top: 1rem;
  margin-bottom: 0.5rem;
  line-height: 1.25;
}

.markdown-content h5 {
  font-size: 1rem;
  font-weight: 600;
  margin-top: 0.75rem;
  margin-bottom: 0.5rem;
  line-height: 1.25;
}

.markdown-content h6 {
  font-size: 0.875rem;
  font-weight: 600;
  margin-top: 0.75rem;
  margin-bottom: 0.5rem;
  line-height: 1.25;
}

.markdown-content p {
  margin-top: 0;
  margin-bottom: 1rem;
}

.markdown-content ul,
.markdown-content ol {
  margin-top: 0;
  margin-bottom: 1rem;
  padding-left: 2rem;
}

.markdown-content li {
  margin-top: 0.25rem;
  margin-bottom: 0.25rem;
}

.markdown-content blockquote {
  margin-top: 0;
  margin-bottom: 1rem;
}

.markdown-content code {
  font-size: 0.875em;
  padding: 0.125rem 0.25rem;
  border-radius: 0.25rem;
}

.markdown-content pre {
  margin-top: 0;
  margin-bottom: 1rem;
  overflow-x: auto;
}

.markdown-content pre p {
  margin-bottom: 0;
}

.markdown-content img {
  max-width: 100%;
  height: auto;
  margin-top: 0.5rem;
  margin-bottom: 0.5rem;
}

.markdown-content hr {
  margin-top: 1.5rem;
  margin-bottom: 1.5rem;
  border: 0;
  border-top: 1px solid;
}

.markdown-content a:not(.removeA) {
  color: #0d6efd !important;
  text-decoration: none;
}

.bg-dark .markdown-content a:not(.removeA) {
  color: #5d9eff !important;
}

.markdown-content a:not(.removeA):hover {
  opacity: 0.8;
}

.bg-dark .markdown-content {
  color: #f8f9fa;
}

.bg-dark .markdown-content :is(h1, h2, h3, h4, h5, h6) {
  color: #f8f9fa;
}

.bg-dark .markdown-content code {
  background-color: rgba(255, 255, 255, 0.1);
  color: #f8f9fa;
}

.bg-dark .markdown-content hr {
  border-top-color: rgba(255, 255, 255, 0.2);
}
</style>
