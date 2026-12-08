/**
 * 从 content/posts 的 Markdown 里找出 GitHub 图片，下载到 content/posts/images，
 * 并写出 content/posts/images.json。正文里的原地址保持不变。
 * 二进制目录由 .gitignore 排除，随 CDN 仓库同步；清单会提交进博客仓库。
 */
import { createHash } from "node:crypto";
import { access, mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const TOKEN = process.env.GITHUB_TOKEN || "";
const DOWNLOAD_CONCURRENCY = 4;
const DOWNLOAD_TIMEOUT_MS = 30000;

const EXT_BY_TYPE = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "image/avif": "avif",
  "image/bmp": "bmp",
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function decodeHtml(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function stripFences(markdown) {
  return markdown.replace(/```[\s\S]*?```/g, "").replace(/~~~[\s\S]*?~~~/g, "");
}

export function isGithubImageUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  if (
    host === "user-images.githubusercontent.com" ||
    host === "private-user-images.githubusercontent.com"
  ) {
    return true;
  }
  if (host !== "github.com") return false;
  return (
    parsed.pathname.startsWith("/user-attachments/assets/") ||
    /\/assets\/[^/]+\/[^/]+$/.test(parsed.pathname)
  );
}

export function extractGithubImageUrls(markdown) {
  const text = stripFences(markdown);
  const urls = new Set();
  const markdownImage =
    /!\[[^\]]*]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g;
  const htmlImage = /<img\b[^>]*?\bsrc\s*=\s*(["'])([^"']+)\1/gi;
  let match;
  while ((match = markdownImage.exec(text))) {
    const url = decodeHtml(match[1].trim());
    if (isGithubImageUrl(url)) urls.add(url);
  }
  while ((match = htmlImage.exec(text))) {
    const url = decodeHtml(match[2].trim());
    if (isGithubImageUrl(url)) urls.add(url);
  }
  return [...urls];
}

function imageId(url) {
  const parsed = new URL(url);
  const segment = decodeURIComponent(parsed.pathname.split("/").pop() || "");
  const bare = segment.replace(/\.[a-z0-9]+$/i, "");
  if (UUID_RE.test(bare)) return bare.toLowerCase();
  return createHash("sha256")
    .update(`${parsed.hostname}${parsed.pathname}`)
    .digest("hex")
    .slice(0, 32);
}

function extFromType(contentType) {
  const type = (contentType || "").split(";")[0].trim().toLowerCase();
  return EXT_BY_TYPE[type] || "";
}

function extFromBytes(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpg";
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return "png";
  }
  if (buf.length >= 6) {
    const gif = buf.subarray(0, 6).toString("ascii");
    if (gif === "GIF87a" || gif === "GIF89a") return "gif";
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  const head = buf.subarray(0, 200).toString("utf8").trimStart().toLowerCase();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) {
    return "svg";
  }
  return "";
}

async function fileExists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function findExisting(imageDir, id) {
  let entries = [];
  try {
    entries = await readdir(imageDir);
  } catch {
    return "";
  }
  return entries.find((name) => new RegExp(`^${id}\\.[a-z0-9]+$`, "i").test(name)) || "";
}

async function downloadImage(url) {
  const headers = {
    Accept: "image/*,*/*;q=0.8",
    "User-Agent": "redcrazyghost-blog-fetch-posts",
  };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
  const response = await fetch(url, {
    headers,
    redirect: "follow",
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  const ext = extFromType(response.headers.get("content-type")) || extFromBytes(bytes);
  if (!ext) {
    throw new Error("不是可识别的图片");
  }
  return { bytes, ext };
}

async function mapPool(items, limit, worker) {
  if (items.length === 0) return;
  const queue = [...items];
  const runners = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length > 0) {
      const item = queue.shift();
      await worker(item);
    }
  });
  await Promise.all(runners);
}

async function collectUrls(postsDir) {
  const entries = await readdir(postsDir);
  const urls = new Set();
  for (const entry of entries) {
    if (!/^\d+\.md$/.test(entry)) continue;
    const markdown = await readFile(path.join(postsDir, entry), "utf8");
    for (const url of extractGithubImageUrls(markdown)) urls.add(url);
  }
  return [...urls].sort();
}

export async function mirrorPostImages(postsDir) {
  const imageDir = path.join(postsDir, "images");
  const manifestFile = path.join(postsDir, "images.json");
  await mkdir(imageDir, { recursive: true });

  const urls = await collectUrls(postsDir);
  const manifest = {};
  let downloaded = 0;
  let reused = 0;
  let failed = 0;

  await mapPool(urls, DOWNLOAD_CONCURRENCY, async (url) => {
    const id = imageId(url);
    try {
      const existing = await findExisting(imageDir, id);
      if (existing) {
        manifest[url] = `/posts/images/${existing}`;
        reused += 1;
        return;
      }
      const { bytes, ext } = await downloadImage(url);
      const filename = `${id}.${ext}`;
      await writeFile(path.join(imageDir, filename), bytes);
      manifest[url] = `/posts/images/${filename}`;
      downloaded += 1;
    } catch (error) {
      failed += 1;
      const reason = error instanceof Error ? error.message : String(error);
      console.error(`图片下载失败 ${url}: ${reason}`);
    }
  });

  const keep = new Set(Object.values(manifest).map((item) => path.basename(item)));
  const stored = await readdir(imageDir);
  let removed = 0;
  for (const name of stored) {
    if (keep.has(name)) continue;
    await unlink(path.join(imageDir, name));
    removed += 1;
  }

  const sorted = Object.fromEntries(
    Object.entries(manifest).sort(([left], [right]) => left.localeCompare(right)),
  );
  const next = `${JSON.stringify(sorted, null, 2)}\n`;
  const prev = (await fileExists(manifestFile))
    ? await readFile(manifestFile, "utf8")
    : "";
  if (prev !== next) {
    await writeFile(manifestFile, next);
    console.log(`wrote ${manifestFile} (${Object.keys(sorted).length} images)`);
  } else {
    console.log(`unchanged ${manifestFile}`);
  }
  console.log(
    `post images: downloaded ${downloaded}, reused ${reused}, failed ${failed}, removed ${removed}`,
  );
}
