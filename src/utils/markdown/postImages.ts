import { config } from "@/config";
import { logger } from "@/utils/logger";

const GITHUB_IMAGE_HOSTS = new Set([
  "user-images.githubusercontent.com",
  "private-user-images.githubusercontent.com",
]);

let manifestTask: Promise<Record<string, string>> | null = null;

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function isGithubImageUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  if (GITHUB_IMAGE_HOSTS.has(host)) return true;
  if (host !== "github.com") return false;
  return (
    parsed.pathname.startsWith("/user-attachments/assets/") ||
    /\/assets\/[^/]+\/[^/]+$/.test(parsed.pathname)
  );
}

function isSafeCdnPath(value: string): boolean {
  return /^\/posts\/images\/[A-Za-z0-9._-]+$/.test(value);
}

function loadManifest(): Promise<Record<string, string>> {
  if (!manifestTask) {
    manifestTask = fetch(`${config.cdn.url}/posts/images.json`, {
      cache: "no-cache",
      signal: AbortSignal.timeout(10000),
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`文章图片清单 ${response.status}`);
        }
        const data: unknown = await response.json();
        if (!data || typeof data !== "object" || Array.isArray(data)) return {};
        const manifest: Record<string, string> = {};
        for (const [url, cdnPath] of Object.entries(data)) {
          if (typeof cdnPath !== "string" || !isSafeCdnPath(cdnPath)) continue;
          if (!isGithubImageUrl(url)) continue;
          manifest[url] = cdnPath;
        }
        return manifest;
      })
      .catch((error: unknown) => {
        logger.error("文章图片清单读取失败:", error);
        return {};
      });
  }
  return manifestTask;
}

export function rewritePostImages(
  html: string,
  manifest: Record<string, string>,
): string {
  if (Object.keys(manifest).length === 0) return html;
  return html.replace(/<img\b([^>]*?)>/gi, (tag, attrs: string) => {
    const srcMatch = /\bsrc\s*=\s*(["'])([^"']*)\1/i.exec(attrs);
    if (!srcMatch) return tag;
    const decoded = decodeHtml(srcMatch[2]);
    const fallback = isGithubImageUrl(decoded)
      ? decoded
      : isGithubImageUrl(srcMatch[2])
        ? srcMatch[2]
        : "";
    const cdnPath = manifest[srcMatch[2]] || manifest[decoded] || "";
    if (!fallback || !isSafeCdnPath(cdnPath)) return tag;

    const cdnUrl = `${config.cdn.url}${cdnPath}`;
    let nextAttrs = attrs
      .replace(/\s*\/\s*$/, "")
      .replace(srcMatch[0], `src=${srcMatch[1]}${escapeAttr(cdnUrl)}${srcMatch[1]}`);
    if (!/\bdata-fallback\s*=/i.test(nextAttrs)) {
      nextAttrs += ` data-fallback="${escapeAttr(fallback)}"`;
    }
    if (!/\bonerror\s*=/i.test(nextAttrs)) {
      nextAttrs +=
        ' onerror="this.onerror=null;if(this.dataset.fallback){this.src=this.dataset.fallback}"';
    }
    return `<img${nextAttrs}>`;
  });
}

export async function applyPostImageCdn(html: string): Promise<string> {
  const manifest = await loadManifest();
  return rewritePostImages(html, manifest);
}
