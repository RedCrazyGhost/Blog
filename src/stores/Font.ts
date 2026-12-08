import { ref, computed } from "vue";
import { defineStore } from "pinia";
import { config } from "@/config";
import { logger } from "@/utils/logger";

type FontLoadStatus = "idle" | "loading" | "success" | "error";

export const useFontStore = defineStore("Font", () => {
  const Font = ref({
    fontFamilyName: config.font.familyName,
    loadUrls: config.font.urls,
    useFont: config.font.fallback,
    status: "idle" as FontLoadStatus,
    error: null as string | null,
  });

  function isCdnUrl(url: string): boolean {
    return url.startsWith(config.cdn.url);
  }

  async function fetchFontData(url: string): Promise<ArrayBuffer> {
    const response = await fetch(
      url,
      isCdnUrl(url) ? { referrerPolicy: "no-referrer-when-downgrade" } : undefined,
    );
    if (!response.ok) {
      throw new Error(`字体请求失败（${response.status}）: ${url}`);
    }
    return response.arrayBuffer();
  }

  /**
   * 按 urls 顺序加载字体。CDN 请求带完整页面 Referer，失败后再试本地字体。
   */
  async function LoadFont(timeout?: number): Promise<void> {
    const loadTimeout = timeout || config.font.timeout;
    if (Font.value.status === "loading") {
      return;
    }

    Font.value.status = "loading";
    Font.value.error = null;

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(new Error(`字体加载超时（${loadTimeout}ms）`));
        }, loadTimeout);
      });

      const loadPromise = (async () => {
        let lastError: unknown;
        for (const url of Font.value.loadUrls) {
          try {
            const data = await fetchFontData(url);
            const font = new FontFace(Font.value.fontFamilyName, data, {
              display: "swap",
            });
            document.fonts.add(font);
            await font.load();
            return;
          } catch (error) {
            lastError = error;
            logger.warn(`字体源失败 (${url}):`, error);
          }
        }
        throw lastError instanceof Error
          ? lastError
          : new Error("字体加载失败");
      })();

      await Promise.race([loadPromise, timeoutPromise]);

      Font.value.useFont = Font.value.fontFamilyName;
      Font.value.status = "success";
      logger.log("字体加载成功:", Font.value.fontFamilyName);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "字体加载失败";
      Font.value.error = errorMessage;
      Font.value.status = "error";
      Font.value.useFont = config.font.fallback;
      logger.error("字体加载失败:", error);
    }
  }

  const GetUseFont = computed(() => {
    return Font.value.useFont;
  });

  const GetIsFontLoaded = computed(() => {
    return Font.value.status === "success";
  });

  const GetFontStatus = computed(() => {
    return Font.value.status;
  });

  const GetFontError = computed(() => {
    return Font.value.error;
  });

  return {
    GetIsFontLoaded,
    GetUseFont,
    GetFontStatus,
    GetFontError,
    LoadFont,
  };
});
