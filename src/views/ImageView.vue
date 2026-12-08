<template>
  <div :class="'image-gallery-container ' + theme.GetBackgroundColorStyle">
    <!-- 图片画廊组件 -->
    <HorizontalImageGallery
      v-for="country in orderedCountries"
      :key="country"
      :images="groupedByCountry[country]"
      :title="country"
      :title-class="'header-' + getCountryClassName(country)"
      :gallery-id="galleryIds[country]"
      @image-click="openFullscreen"
    >
      <!-- 樱花花瓣插槽（仅日本） -->
      <template v-if="getCountryClassName(country) === 'japan'" #header-extra>
        <span class="sakura-petal sakura-1"></span>
        <span class="sakura-petal sakura-2"></span>
        <span class="sakura-petal sakura-3"></span>
        <span class="sakura-petal sakura-4"></span>
        <span class="sakura-petal sakura-5"></span>
        <span class="sakura-petal sakura-6"></span>
      </template>
    </HorizontalImageGallery>

    <!-- 图片模态框 -->
    <div v-if="selectedImage" class="image-modal" @click="closeImageModal">
      <div class="modal-content" @click.stop>
        <button class="modal-close" aria-label="关闭" @click="closeImageModal">
          <font-awesome-icon icon="fas fa-times" />
        </button>
        <div v-if="selectedImage.failed" class="image-fallback">
          <font-awesome-icon icon="far fa-image" />
        </div>
        <img
          v-show="!selectedImage.failed"
          :src="CDN.getURL(selectedImage.path)"
          :alt="selectedImage.alt"
          referrerpolicy="no-referrer-when-downgrade"
          @load="selectedImage.failed = false"
          @error="selectedImage.failed = true"
        />
        <div class="modal-info">
          <h3>{{ selectedImage.title }}</h3>
          <p v-if="selectedImage.desc">{{ selectedImage.desc }}</p>
        </div>
        <button
          v-if="currentImageIndex > 0"
          class="modal-nav modal-nav-prev"
          aria-label="上一张"
          @click="navigateImage(-1)"
        >
          <font-awesome-icon icon="fas fa-chevron-left" />
        </button>
        <button
          v-if="currentImageIndex < currentImageList.length - 1"
          class="modal-nav modal-nav-next"
          aria-label="下一张"
          @click="navigateImage(1)"
        >
          <font-awesome-icon icon="fas fa-chevron-right" />
        </button>
      </div>
    </div>

    <!-- 全屏查看模态框 -->
    <div
      v-if="fullscreenImage"
      class="fullscreen-modal"
      @click="closeFullscreen"
    >
      <button
        class="fullscreen-close"
        aria-label="关闭全屏"
        @click="closeFullscreen"
      >
        <font-awesome-icon icon="fas fa-times" />
      </button>
      <div
        v-if="fullscreenImage.failed"
        class="image-fallback image-fallback-fullscreen"
        @click.stop
      >
        <font-awesome-icon icon="far fa-image" />
      </div>
      <div
        v-if="fullscreenLoading && !fullscreenImage.failed"
        class="fullscreen-loading"
      >
        <font-awesome-icon icon="fas fa-rotate" spin />
      </div>
      <img
        v-show="!fullscreenImage.failed"
        ref="fullscreenImgRef"
        :class="{ 'fullscreen-pending': fullscreenLoading }"
        :src="CDN.getURL(fullscreenImage.path)"
        :alt="fullscreenImage.alt"
        referrerpolicy="no-referrer-when-downgrade"
        @load="onFullscreenLoad"
        @error="onFullscreenError"
        @click.stop
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useCDNStore } from "@/stores/CDN";
import { useThemeStore } from "@/stores/Theme";
import { ref, computed, nextTick } from "vue";
import HorizontalImageGallery from "@/components/image/HorizontalImageGallery.vue";
import type { ImageItem } from "@/types/image";
import { initialImages } from "@/data/images";

const CDN = useCDNStore();
const theme = useThemeStore();

const Images = ref(initialImages);

// 按国家分组
const groupedByCountry = computed(() => {
  const grouped: Record<string, ImageItem[]> = {};
  Images.value.forEach((image) => {
    if (!grouped[image.country]) {
      grouped[image.country] = [];
    }
    grouped[image.country].push(image);
  });
  return grouped;
});

// 国家展示顺序：中国固定第一，其余按出现顺序
const orderedCountries = computed(() => {
  const countries = Object.keys(groupedByCountry.value);
  return countries.sort((a, b) => {
    if (a === "中国") return -1;
    if (b === "中国") return 1;
    return 0;
  });
});

const galleryIds = computed(() => {
  const ids: Record<string, string> = {};
  Object.keys(groupedByCountry.value).forEach((country) => {
    ids[country] = `gallery-${country}`;
  });
  return ids;
});

// 将中文国家名转换为英文类名
function getCountryClassName(country: string): string {
  const nameMap: Record<string, string> = {
    "日本": "japan",
    "中国": "china",
    "美国": "usa",
    "法国": "france",
    "意大利": "italy",
  };
  return nameMap[country] || "default";
}

// 图片模态框状态
const selectedImage = ref<ImageItem | null>(null);
const currentImageList = ref<ImageItem[]>([]);
const currentImageIndex = ref(0);

function closeImageModal() {
  selectedImage.value = null;
  currentImageList.value = [];
  currentImageIndex.value = 0;
  document.body.style.overflow = "";
}

function navigateImage(direction: number) {
  const newIndex = currentImageIndex.value + direction;
  if (newIndex >= 0 && newIndex < currentImageList.value.length) {
    currentImageIndex.value = newIndex;
    selectedImage.value = currentImageList.value[newIndex];
  }
}

// 全屏查看。加载状态单独记，避免缩略图的 isLoading 把原图转圈卡住。
const fullscreenImage = ref<ImageItem | null>(null);
const fullscreenLoading = ref(false);
const fullscreenImgRef = ref<HTMLImageElement | null>(null);

function onFullscreenLoad() {
  fullscreenLoading.value = false;
  if (!fullscreenImage.value) return;
  fullscreenImage.value.failed = false;
  fullscreenImage.value.isLoading = false;
}

function onFullscreenError() {
  fullscreenLoading.value = false;
  if (fullscreenImage.value) fullscreenImage.value.failed = true;
}

function openFullscreen(image: ImageItem) {
  fullscreenImage.value = image;
  fullscreenLoading.value = !image.failed;
  document.body.style.overflow = "hidden";
  nextTick(() => {
    const img = fullscreenImgRef.value;
    if (!img?.complete) return;
    if (img.naturalWidth > 0) onFullscreenLoad();
    else if (img.getAttribute("src")) onFullscreenError();
  });
}

function closeFullscreen() {
  fullscreenImage.value = null;
  fullscreenLoading.value = false;
  document.body.style.overflow = "";
}
</script>

<style scoped>
/* 樱花花瓣样式 */
.sakura-petal {
  position: absolute;
  width: 10px;
  height: 10px;
  background: rgba(255, 255, 255, 0.8);
  border-radius: 50% 0 50% 0;
  pointer-events: none;
  z-index: 1;
  top: -20px;
}

/* 每个花瓣的不同位置和动画 */
.sakura-1 {
  left: 10%;
  animation: sakura-fall-1 8s infinite linear;
}

.sakura-2 {
  left: 25%;
  animation: sakura-fall-2 10s infinite linear;
  animation-delay: 1s;
}

.sakura-3 {
  left: 40%;
  animation: sakura-fall-3 9s infinite linear;
  animation-delay: 2s;
}

.sakura-4 {
  left: 55%;
  animation: sakura-fall-1 11s infinite linear;
  animation-delay: 0.5s;
}

.sakura-5 {
  left: 70%;
  animation: sakura-fall-2 9.5s infinite linear;
  animation-delay: 1.5s;
}

.sakura-6 {
  left: 85%;
  animation: sakura-fall-3 10.5s infinite linear;
  animation-delay: 2.5s;
}


/* 樱花飘落动画 - 不同的路径和速度 */
@keyframes sakura-fall-1 {
  0% {
    transform: translateY(-50px) translateX(0) rotate(0deg);
    opacity: 1;
  }
  50% {
    transform: translateY(150px) translateX(30px) rotate(180deg);
    opacity: 0.8;
  }
  100% {
    transform: translateY(300px) translateX(-20px) rotate(360deg);
    opacity: 0;
  }
}

@keyframes sakura-fall-2 {
  0% {
    transform: translateY(-50px) translateX(0) rotate(0deg);
    opacity: 1;
  }
  50% {
    transform: translateY(180px) translateX(-40px) rotate(180deg);
    opacity: 0.7;
  }
  100% {
    transform: translateY(350px) translateX(50px) rotate(360deg);
    opacity: 0;
  }
}

@keyframes sakura-fall-3 {
  0% {
    transform: translateY(-50px) translateX(0) rotate(0deg);
    opacity: 1;
  }
  50% {
    transform: translateY(200px) translateX(25px) rotate(180deg);
    opacity: 0.6;
  }
  100% {
    transform: translateY(400px) translateX(-35px) rotate(360deg);
    opacity: 0;
  }
}

/* 图片模态框 */
.image-modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.9);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
  padding: 2rem;
}

.modal-content {
  position: relative;
  max-width: 90vw;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.modal-content img {
  max-width: 100%;
  max-height: 80vh;
  object-fit: contain;
  border-radius: 8px;
}

.image-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  width: min(90vw, 480px);
  height: min(50vh, 320px);
  color: rgba(255, 255, 255, 0.75);
  font-size: 4rem;
}

.image-fallback-fullscreen {
  width: 100%;
  height: 100%;
}

.modal-close {
  position: absolute;
  top: -40px;
  right: 0;
  background: rgba(255, 255, 255, 0.2);
  border: none;
  color: white;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.3s;
}

.modal-close:hover {
  background: rgba(255, 255, 255, 0.3);
  transform: scale(1.1);
}

.modal-info {
  margin-top: 1rem;
  text-align: center;
  color: white;
}

.modal-info h3 {
  margin: 0 0 0.5rem 0;
  font-size: 1.5rem;
}

.modal-info p {
  margin: 0.25rem 0;
  opacity: 0.9;
}

.modal-nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  background: rgba(255, 255, 255, 0.2);
  border: none;
  color: white;
  width: 50px;
  height: 50px;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.3s;
}

.modal-nav svg {
  font-size: 1.5rem;
}

.modal-nav:hover {
  background: rgba(255, 255, 255, 0.3);
  transform: translateY(-50%) scale(1.1);
}

.modal-nav-prev {
  left: -60px;
}

.modal-nav-next {
  right: -60px;
}

/* 全屏查看模态框 */
.fullscreen-modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.95);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10000;
  padding: 1rem;
}

.fullscreen-modal img {
  max-width: 100vw;
  max-height: 100vh;
  width: auto;
  height: auto;
  object-fit: contain;
}

.fullscreen-pending {
  opacity: 0;
}

.fullscreen-loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.75);
  font-size: 2.5rem;
  pointer-events: none;
}

.fullscreen-close {
  position: absolute;
  top: 1rem;
  right: 1rem;
  background: rgba(255, 255, 255, 0.2);
  border: none;
  color: white;
  width: 50px;
  height: 50px;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.3s;
  z-index: 10001;
}

.fullscreen-close:hover {
  background: rgba(255, 255, 255, 0.3);
  transform: scale(1.1);
}

.fullscreen-close svg {
  font-size: 1.5rem;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .image-gallery-container {
    padding: 1rem 0.5rem;
  }

  .gallery-content {
    padding: 1rem;
  }

  .gallery-item {
    width: 280px;
  }

  .nav-btn {
    width: 36px;
    height: 36px;
  }

  .nav-btn-left {
    left: -18px;
    transform: translate(-50%, -50%);
  }

  .nav-btn-right {
    right: -18px;
    transform: translate(50%, -50%);
  }

  .scroll-fade {
    width: 40px;
  }

  .section-title {
    font-size: 1.5rem;
  }

  .modal-nav-prev {
    left: 10px;
  }

  .modal-nav-next {
    right: 10px;
  }

  .modal-close {
    top: 10px;
    right: 10px;
  }
}
</style>
