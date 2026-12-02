<template>
  <div
    :class="[
      'mt-6 rounded-lg shadow-md',
      theme.GetThemeColor === 'light'
        ? 'bg-white border border-gray-200'
        : 'bg-gray-800 border border-white/10',
      theme.GetThemeStyle,
    ]"
  >
    <div
      :class="[
        'px-4 py-3 border-b',
        theme.GetThemeColor === 'light'
          ? 'border-gray-200'
          : 'bg-white/5 border-white/10',
      ]"
    >
      <router-link
        :class="'removeA ' + theme.GetThemeStyle"
        :to="{ path: 'markdown/' + props.markdown.number }"
        @click="scrollToTop"
      >
        <h5 class="removeMarginBottom">{{ props.markdown.title }}</h5>
      </router-link>
    </div>

    <div class="px-4 py-4">
      <router-link
        :class="'removeA ' + theme.GetThemeStyle"
        :to="{ path: 'markdown/' + props.markdown.number }"
        @click="scrollToTop"
      >
        <div
          :id="'miniMD-' + props.markdown.number"
          ref="miniContentRef"
          class="markdown-content"
          v-html="miniMarkdownHTML"
        ></div>

        <p class="mt-1">
          <small class="text-gray-600">更多详细内容请单击查看！</small>
        </p>
        <p class="mt-1">
          <small class="text-gray-600"
            ><font-awesome-icon
              class="iconTheme"
              icon="fa-regular fa-calendar-plus"
            />
            {{ formatDate(props.markdown.created_at) }}</small
          >
          <small
            v-if="
              formatDate(props.markdown.created_at) !==
              formatDate(props.markdown.updated_at)
            "
            class="text-gray-600 ml-4"
          >
            <font-awesome-icon
              class="iconTheme"
              icon="fa-solid fa-hourglass-half"
            />
            {{ formatDate(props.markdown.updated_at) }}
          </small>
        </p>
      </router-link>
    </div>

    <div
      v-if="props.markdown.labels.length !== 0"
      :class="[
        'px-4 py-3 border-t',
        theme.GetThemeColor === 'light'
          ? 'border-gray-200'
          : 'bg-white/5 border-white/10',
      ]"
    >
      <Tag v-for="tag in props.markdown.labels" :key="tag.id" :tag="tag" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { formatDate } from "@/utils/date";
import { bindCodeBlockCopy } from "@/utils/markdown/codeBlockCopy";
import { useThemeStore } from "@/stores/Theme";
import { useMarkdownStore } from "@/stores/Markdown";
import Tag from "@/components/common/Tag.vue";
import type { MarkdownContent } from "@/types/markdown";
import {
  ref,
  onMounted,
  watch,
  nextTick,
  onUnmounted,
  computed,
} from "vue";
import { renderMermaid } from "@/utils/markdown/mermaid";

const excerptCache = new Map<string, string>();

const theme = useThemeStore();
const m = useMarkdownStore();
const props = defineProps<{ markdown: MarkdownContent }>();
const miniMarkdownHTML = ref<string>("");
const miniContentRef = ref<HTMLElement | null>(null);
const isParsing = ref(false);
let unbindCopy: (() => void) | null = null;
const windowWidth = ref<number>(
  typeof window !== "undefined" ? window.innerWidth : 1024,
);

// 根据窗口宽度计算最大长度
const maxLength = computed(() => {
  // 根据窗口宽度动态调整：小屏幕50，中等屏幕100，大屏幕150
  if (windowWidth.value < 768) {
    return 50;
  } else if (windowWidth.value < 1024) {
    return 100;
  } else {
    return 150;
  }
});

/**
 * 智能截取 markdown 内容，使用 AST 解析法确保准确性
 * @param str markdown 文本
 * @param maxLength 最大长度（字符数，默认 50）
 * @returns 截取后的 markdown 文本
 */
function MiniBody(str: string, maxLength: number = 50): string {
  if (!str) return "";

  // 如果内容长度小于限制，直接返回
  if (str.length <= maxLength) {
    return str;
  }

  // 从 maxLength 开始向后查找结束位置
  // 结束的位置：结束的标点符号、markdown 的代码块、段落 \n

  // 检查是否在代码块内（查找 ``` 或 ```）
  const codeBlockStart = /```[\s\S]*?```/g;
  let lastCodeBlockEnd = -1;
  let match: RegExpExecArray | null;

  // 找到所有代码块，检查 maxLength 是否在某个代码块内
  while ((match = codeBlockStart.exec(str)) !== null) {
    const codeBlockStartPos = match.index;
    const codeBlockEndPos = match.index + match[0].length;

    // 如果 maxLength 在代码块内，需要保留整个代码块
    if (codeBlockStartPos < maxLength && maxLength < codeBlockEndPos) {
      // 返回到代码块结束位置
      return str.substring(0, codeBlockEndPos);
    }

    // 记录最后一个代码块的结束位置
    if (codeBlockEndPos > lastCodeBlockEnd) {
      lastCodeBlockEnd = codeBlockEndPos;
    }
  }

  // 判断是不是在 markdown 图片文本内容内
  // 图片格式：![alt text](url) 或 ![alt text](url "title")
  const imageRegex = /!\[([^\]]*)\]\(([^)]+)(?:\s+["']([^"']+)["'])?\)/g;
  let imageMatch: RegExpExecArray | null;

  // 重置正则表达式的 lastIndex，因为之前可能被其他正则使用过
  imageRegex.lastIndex = 0;

  // 找到所有图片，检查 maxLength 是否在某个图片内
  while ((imageMatch = imageRegex.exec(str)) !== null) {
    const imageStartPos = imageMatch.index;
    const imageEndPos = imageMatch.index + imageMatch[0].length;

    // 如果 maxLength 在图片语法内，需要保留整个图片
    if (imageStartPos < maxLength && maxLength < imageEndPos) {
      // 返回到图片结束位置
      return str.substring(0, imageEndPos);
    }
  }

  // 如果不在代码块和图片内，从 maxLength 开始向后查找合适的截断点
  // 优先查找标点符号
  const punctuationRegex = /[。！？]/;
  for (let i = maxLength; i < str.length; i++) {
    if (punctuationRegex.test(str[i])) {
      return str.substring(0, i + 1);
    }
  }

  // 其次查找换行符 \n
  const newlineIndex = str.indexOf("\n", maxLength);
  if (newlineIndex !== -1 && newlineIndex < maxLength + 100) {
    return str.substring(0, newlineIndex);
  }

  // 如果都没找到合适的截断点，返回完整内容
  return str;
}

function excerptCacheKey(): string {
  return `${props.markdown.number}:${props.markdown.updated_at}:${maxLength.value}`;
}

async function applyExcerpt(html: string) {
  if (html === miniMarkdownHTML.value) return;
  miniMarkdownHTML.value = html;
  await nextTick();
  setupCodeCopy();
  await renderMermaid(miniContentRef.value);
}

async function parseMiniMarkdown() {
  if (isParsing.value) return;

  const cacheKey = excerptCacheKey();
  const cached = excerptCache.get(cacheKey);
  if (cached !== undefined) {
    await applyExcerpt(cached);
    return;
  }

  isParsing.value = true;
  try {
    const miniBody = MiniBody(props.markdown.body, maxLength.value);
    const parsed = await m.parseMarkdownHTML(miniBody);
    excerptCache.set(cacheKey, parsed);
    await applyExcerpt(parsed);
  } finally {
    isParsing.value = false;
  }
}

function setupCodeCopy() {
  if (unbindCopy) {
    unbindCopy();
    unbindCopy = null;
  }
  const el =
    miniContentRef.value ??
    document.getElementById(`miniMD-${props.markdown.number}`);
  if (el) {
    unbindCopy = bindCodeBlockCopy(el);
  }
}

// 窗口大小变化处理函数
function handleResize() {
  const newWidth = window.innerWidth;
  // 计算新的 maxLength
  let newMaxLength = 50;
  if (newWidth < 768) {
    newMaxLength = 50;
  } else if (newWidth < 1024) {
    newMaxLength = 100;
  } else {
    newMaxLength = 150;
  }

  if (newMaxLength !== maxLength.value) {
    windowWidth.value = newWidth;
  }
}

onMounted(() => {
  parseMiniMarkdown();
  // 监听窗口大小变化
  window.addEventListener("resize", handleResize, { passive: true });
});

// 组件卸载时清理定时器和事件监听器
onUnmounted(() => {
  if (unbindCopy) {
    unbindCopy();
    unbindCopy = null;
  }
  window.removeEventListener("resize", handleResize);
});

// 只在内容真正变化时渲染，避免 onUpdated 重复触发
watch(
  () => props.markdown.body,
  () => {
    parseMiniMarkdown();
  },
  { immediate: false },
);

watch(windowWidth, () => {
  void parseMiniMarkdown();
});

function scrollToTop() {
  window.scrollTo({
    top: 0,
  });
}
</script>
<style scoped>
.removeMarginBottom {
  margin-bottom: 0rem;
}

.removeA {
  text-decoration: none;
}
</style>
