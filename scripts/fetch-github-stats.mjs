/**
 * 拉取 GitHub 公开统计，写入 public/data/github-readme-stats.json
 * 由 GitHub Actions 每日执行，或本地 npm run fetch-github-stats
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.join(__dirname, "../public/data/github-readme-stats.json");

const OWNER = process.env.VITE_GITHUB_OWNER || "RedCrazyGhost";
const API = (
  process.env.VITE_GITHUB_API_BASE_URL || "https://api.github.com"
).replace(/\/$/, "");
const TOKEN = process.env.GITHUB_TOKEN || "";

const LANG_COLORS = {
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Vue: "#41b883",
  Java: "#b07219",
  Go: "#00ADD8",
  HTML: "#e34c26",
  CSS: "#563d7c",
  Python: "#3572A5",
  Shell: "#89e051",
  Makefile: "#427819",
  Dockerfile: "#384d54",
};
const TOP_LANG_COUNT = 7;
const OTHER_LANG_COLOR = "#8b949e";
const RANK_LEVELS = ["S", "A+", "A", "A-", "B+", "B", "B-", "C+", "C"];
const RANK_THRESHOLDS = [1, 12.5, 25, 37.5, 50, 62.5, 75, 87.5, 100];

const FALLBACK = {
  stars: 13,
  commits: 302,
  totalCommits: 748,
  pullRequests: 17,
  issues: 55,
  followers: 6,
  languages: [
    { name: "TypeScript", bytes: 650324, color: "#3178c6" },
    { name: "Java", bytes: 579384, color: "#b07219" },
    { name: "Vue", bytes: 481138, color: "#41b883" },
    { name: "JavaScript", bytes: 319841, color: "#f1e05a" },
    { name: "Go", bytes: 122129, color: "#00ADD8" },
    { name: "HTML", bytes: 102356, color: "#e34c26" },
    { name: "CSS", bytes: 80665, color: "#563d7c" },
    { name: "其他", bytes: 10694, color: "#8b949e" },
  ],
};

function langColor(name) {
  return LANG_COLORS[name] ?? OTHER_LANG_COLOR;
}

function exponentialCdf(x) {
  return 1 - 2 ** -x;
}

function logNormalCdf(x) {
  return x / (1 + x);
}

function calculateGithubRank(input) {
  const reviews = input.reviews ?? 0;
  const weights = {
    commits: 2,
    pullRequests: 3,
    issues: 1,
    reviews: 1,
    stars: 4,
    followers: 1,
  };
  const totalWeight =
    weights.commits +
    weights.pullRequests +
    weights.issues +
    weights.reviews +
    weights.stars +
    weights.followers;
  const score =
    weights.commits * exponentialCdf(input.commits / 250) +
    weights.pullRequests * exponentialCdf(input.pullRequests / 50) +
    weights.issues * exponentialCdf(input.issues / 25) +
    weights.reviews * exponentialCdf(reviews / 2) +
    weights.stars * logNormalCdf(input.stars / 50) +
    weights.followers * logNormalCdf(input.followers / 10);
  const percentile = (1 - score / totalWeight) * 100;
  const level =
    RANK_LEVELS[
      RANK_THRESHOLDS.findIndex((threshold) => percentile <= threshold)
    ] ?? "C";
  return { level, percentile };
}

function toDisplayLanguages(bytesByName, limit = TOP_LANG_COUNT) {
  const sorted = Object.entries(bytesByName)
    .filter(([, bytes]) => bytes > 0)
    .sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, limit).map(([name, bytes]) => ({
    name,
    bytes,
    color: langColor(name),
  }));
  const rest = sorted.slice(limit).reduce((sum, [, bytes]) => sum + bytes, 0);
  if (rest > 0) {
    top.push({ name: "其他", bytes: rest, color: OTHER_LANG_COLOR });
  }
  return top;
}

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

function gh(apiPath) {
  return ghJson(`${API}${apiPath}`);
}

async function mapPool(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await fn(items[index]);
    }
  }

  const workers = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workers }, () => worker()));
  return results;
}

async function fetchOwnedRepos(owner) {
  const all = [];
  for (let page = 1; page <= 5; page += 1) {
    const batch = await gh(
      `/users/${encodeURIComponent(owner)}/repos?per_page=100&type=owner&page=${page}`,
    );
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

function sinceOneYear() {
  const date = new Date();
  date.setFullYear(date.getFullYear() - 1);
  return date.toISOString().slice(0, 10);
}

async function searchTotal(apiPath) {
  const data = await gh(apiPath);
  return data.total_count ?? 0;
}

function topStarredRepos(repos, limit = 3) {
  return repos
    .filter((repo) => repo.stargazers_count > 0)
    .sort((a, b) => b.stargazers_count - a.stargazers_count)
    .slice(0, limit)
    .map((repo) => ({
      name: repo.name,
      stars: repo.stargazers_count,
      url: repo.html_url,
    }));
}

async function fetchStats() {
  const [userResult, repos] = await Promise.all([
    gh(`/users/${encodeURIComponent(OWNER)}`).catch(() => null),
    fetchOwnedRepos(OWNER),
  ]);

  const stars = repos.reduce(
    (sum, repo) => sum + (repo.stargazers_count || 0),
    0,
  );
  const forks = repos.reduce((sum, repo) => sum + (repo.forks_count || 0), 0);
  const followers = userResult?.followers ?? FALLBACK.followers;
  const sourceRepos = repos.filter((repo) => !repo.fork && repo.language);

  const langMaps = await mapPool(sourceRepos, 6, async (repo) => {
    try {
      return await ghJson(repo.languages_url);
    } catch {
      return {};
    }
  });

  const bytesByName = {};
  for (const langMap of langMaps) {
    for (const [name, bytes] of Object.entries(langMap)) {
      bytesByName[name] = (bytesByName[name] ?? 0) + bytes;
    }
  }

  const since = sinceOneYear();
  const [commitsR, totalCommitsR, prsR, issuesR] = await Promise.allSettled([
    searchTotal(
      `/search/commits?q=${encodeURIComponent(`author:${OWNER} committer-date:>=${since}`)}&per_page=1`,
    ),
    searchTotal(
      `/search/commits?q=${encodeURIComponent(`author:${OWNER}`)}&per_page=1`,
    ),
    searchTotal(
      `/search/issues?q=${encodeURIComponent(`author:${OWNER} type:pr`)}&per_page=1`,
    ),
    searchTotal(
      `/search/issues?q=${encodeURIComponent(`author:${OWNER} type:issue`)}&per_page=1`,
    ),
  ]);

  const commits = commitsR.status === "fulfilled" ? commitsR.value : FALLBACK.commits;
  const pullRequests =
    prsR.status === "fulfilled" ? prsR.value : FALLBACK.pullRequests;
  const issues = issuesR.status === "fulfilled" ? issuesR.value : FALLBACK.issues;

  return {
    stars,
    commits,
    totalCommits:
      totalCommitsR.status === "fulfilled"
        ? totalCommitsR.value
        : FALLBACK.totalCommits,
    pullRequests,
    issues,
    repos: repos.length,
    forks,
    followers,
    rank: calculateGithubRank({
      commits,
      pullRequests,
      issues,
      stars,
      followers,
    }),
    topRepos: topStarredRepos(repos),
    languages:
      Object.keys(bytesByName).length > 0
        ? toDisplayLanguages(bytesByName)
        : FALLBACK.languages,
  };
}

const stats = await fetchStats();

let existing = null;
try {
  existing = JSON.parse(await readFile(OUT_FILE, "utf8"));
} catch {
  existing = null;
}

if (existing && JSON.stringify(existing.stats) === JSON.stringify(stats)) {
  console.log(`unchanged ${OUT_FILE}`);
} else {
  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(
    OUT_FILE,
    `${JSON.stringify({ generatedAt: new Date().toISOString(), stats }, null, 2)}\n`,
  );
  console.log(`wrote ${OUT_FILE}`);
}
