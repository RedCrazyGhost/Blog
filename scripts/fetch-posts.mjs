/**
 * 拉取作为文章的 GitHub Issue，写入 content/posts。
 * 写完正文后，把其中的 GitHub 图片镜像到 content/posts/images，并更新 images.json。
 * 由 GitHub Actions 在每日同步和 Issue 变动时执行，或本地 npm run fetch-posts。
 */
import { access, mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mirrorPostImages } from "./mirror-post-images.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, "../content/posts");
const INDEX_FILE = path.join(OUT_DIR, "index.json");

const OWNER = process.env.VITE_GITHUB_OWNER || "RedCrazyGhost";
const REPO = process.env.VITE_GITHUB_REPO || "blog";
const API = (
  process.env.VITE_GITHUB_API_BASE_URL || "https://api.github.com"
).replace(/\/$/, "");
const TOKEN = process.env.GITHUB_TOKEN || "";
const README_ISSUE = 1;
const PAGE_SIZE = 100;

async function ghJson(url) {
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`GitHub ${response.status} ${url}`);
  }
  return response.json();
}

function isArticle(issue) {
  if (!issue || issue.number === README_ISSUE) return false;
  if (issue.pull_request) return false;
  return issue.user?.login === OWNER;
}

function toMeta(issue) {
  const labels = Array.isArray(issue.labels) ? issue.labels : [];
  return {
    number: issue.number,
    title: issue.title ?? "",
    created_at: issue.created_at,
    updated_at: issue.updated_at,
    labels: labels
      .filter((label) => label && typeof label === "object" && label.name)
      .map((label) => ({
        id: label.id ?? 0,
        name: label.name,
        color: label.color ?? "",
        description: label.description || "",
      })),
  };
}

async function listArticles() {
  const collected = [];
  let page = 1;

  while (true) {
    const url = new URL(`${API}/repos/${OWNER}/${REPO}/issues`);
    url.searchParams.set("creator", OWNER);
    url.searchParams.set("state", "open");
    url.searchParams.set("per_page", String(PAGE_SIZE));
    url.searchParams.set("page", String(page));
    const issues = await ghJson(url);
    for (const issue of issues) {
      if (isArticle(issue)) collected.push(issue);
    }
    if (!Array.isArray(issues) || issues.length < PAGE_SIZE) break;
    page += 1;
  }

  collected.sort((a, b) => b.number - a.number);
  return collected;
}

async function fileExists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function readIndex() {
  try {
    const parsed = JSON.parse(await readFile(INDEX_FILE, "utf8"));
    const posts = Array.isArray(parsed?.posts) ? parsed.posts : [];
    return {
      generated_at: typeof parsed?.generated_at === "string" ? parsed.generated_at : "",
      posts,
    };
  } catch {
    return { generated_at: "", posts: [] };
  }
}

const generatedAt = new Date().toISOString();
const articles = await listArticles();
await mkdir(OUT_DIR, { recursive: true });

const existing = await readIndex();
const existingByNumber = new Map(
  existing.posts
    .filter((post) => post && typeof post.number === "number")
    .map((post) => [post.number, post]),
);
const indexExisted = await fileExists(INDEX_FILE);

const nextPosts = [];
const keep = new Set();
let changed = !indexExisted;

for (const issue of articles) {
  const meta = toMeta(issue);
  nextPosts.push(meta);
  keep.add(meta.number);
  const prev = existingByNumber.get(meta.number);
  const filePath = path.join(OUT_DIR, `${meta.number}.md`);
  if (!(await fileExists(filePath)) || !prev || prev.updated_at !== meta.updated_at) {
    await writeFile(filePath, issue.body ?? "", "utf8");
    changed = true;
  }
}

const entries = await readdir(OUT_DIR);
for (const entry of entries) {
  const match = /^(\d+)\.md$/.exec(entry);
  if (!match) continue;
  const number = Number(match[1]);
  if (keep.has(number)) continue;
  await unlink(path.join(OUT_DIR, entry));
  changed = true;
}

if (JSON.stringify(existing.posts) !== JSON.stringify(nextPosts)) {
  changed = true;
}

if (!changed) {
  console.log(`unchanged ${INDEX_FILE}`);
} else {
  await writeFile(
    INDEX_FILE,
    `${JSON.stringify({ generated_at: generatedAt, posts: nextPosts }, null, 2)}\n`,
  );
  console.log(`wrote ${INDEX_FILE} (${nextPosts.length} posts)`);
}

try {
  await mirrorPostImages(OUT_DIR);
} catch (error) {
  console.error("文章图片镜像失败:", error);
}
