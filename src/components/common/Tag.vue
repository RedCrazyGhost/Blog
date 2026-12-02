<template>
  <span
    :class="
      'tag inline-block px-2 py-1 text-xs font-semibold rounded text-white ' +
      tagStyle
    "
    :style="{ backgroundColor: '#' + props.tag.color }"
  >
    <font-awesome-icon
      v-if="iconArgs"
      class="iconTheme"
      :icon="iconArgs"
    />
    {{ props.tag.name }}
  </span>
</template>
<script setup lang="ts">
import { findIconDefinition } from "@fortawesome/fontawesome-svg-core";
import type { IconName, IconPrefix } from "@fortawesome/fontawesome-svg-core";
import { ref } from "vue";
type TagData = {
  name: string;
  color: string;
  description: string;
};

const props = defineProps<{ tag: TagData }>();
const tagStyle = ref<string[]>([]);

const prefixByToken: Record<string, IconPrefix> = {
  "fa-solid": "fas",
  "fa-regular": "far",
  "fa-brands": "fab",
};

function resolveTagIcon(description: string): [string, string] | null {
  const tokens = description.split(/\s+/);
  const prefixToken =
    tokens.find((token) => token in prefixByToken) ?? "fa-solid";
  const nameToken = tokens.find(
    (token) => token.startsWith("fa-") && !(token in prefixByToken),
  );
  if (!nameToken) return null;
  const prefix = prefixByToken[prefixToken];
  const iconName = nameToken.slice(3) as IconName;
  if (!findIconDefinition({ prefix, iconName })) return null;
  return [prefixToken, nameToken];
}

const iconArgs = resolveTagIcon(props.tag.description || "");

props.tag.description.split(" ").forEach((element: string) => {
  if (element.startsWith("tag-")) {
    tagStyle.value.push(element);
  }
});
</script>
<style>
.tag {
  margin-right: 6px;
}

/* .tag-rainbow {
  background: linear-gradient(
      217deg,
      rgba(255, 0, 0, 0.8),
      rgba(255, 0, 0, 0) 70.71%
    ),
    linear-gradient(127deg, rgba(0, 255, 0, 0.8), rgba(0, 255, 0, 0) 70.71%),
    linear-gradient(336deg, rgba(0, 0, 255, 0.8), rgba(0, 0, 255, 0) 70.71%) !important;
} */
.tag-gradual {
  background: linear-gradient(
      45deg,
      rgba(255, 156, 0, 0.9) 0%,
      rgba(255, 156, 0, 0) 50%
    ),
    linear-gradient(
      135deg,
      rgba(0, 191, 255, 0.9) 50%,
      rgba(0, 191, 255, 0) 100%
    ),
    linear-gradient(225deg, rgba(128, 0, 128, 0.9) 0%, rgba(128, 0, 128, 0) 50%),
    linear-gradient(
      315deg,
      rgba(255, 255, 0, 0.9) 50%,
      rgba(255, 255, 0, 0) 100%
    );
  background-size: 400% 400%;
  background-position: left top;
  animation: rainbowShift 5s ease-in-out infinite;
}

@keyframes rainbowShift {
  0% {
    background-position: left center;
  }

  50% {
    background-position: right center;
  }

  100% {
    background-position: left center;
  }
}
</style>
