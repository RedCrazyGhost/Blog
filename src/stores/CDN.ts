import { defineStore } from "pinia";
import { config } from "@/config";

export const useCDNStore = defineStore("CDN", () => {
  function getURL(SourcePath: string) {
    return config.cdn.url + SourcePath;
  }

  return {
    getURL,
  };
});
