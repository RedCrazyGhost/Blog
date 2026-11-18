import { config } from "@/config";
import type {
  GithubLangStat,
  GithubRank,
  GithubReadmeStats,
  GithubTopRepo,
} from "@/types/githubProfile";

const LANG_COLORS: Record<string, string> = {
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

interface GhRepo {
  name: string;
  fork: boolean;
  stargazers_count: number;
  forks_count: number;
  html_url: string;
  language: string | null;
  languages_url: string;
}

interface GhUser {
  followers?: number;
}

interface GhSearch {
  total_count?: number;
}

interface RankInput {
  commits: number;
  pullRequests: number;
  issues: number;
  stars: number;
  followers: number;
  reviews?: number;
}

function langColor(name: string): string {
  return LANG_COLORS[name] ?? OTHER_LANG_COLOR;
}

function exponentialCdf(x: number): number {
  return 1 - 2 ** -x;
}

function logNormalCdf(x: number): number {
  return x / (1 + x);
}

/** 与 anuraghazra/github-readme-stats calculateRank 相同。公开接口没有评审数，按 0 计。 */
export function calculateGithubRank(input: RankInput): GithubRank {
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

function toDisplayLanguages(
  bytesByName: Record<string, number>,
  limit = TOP_LANG_COUNT,
): GithubLangStat[] {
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

const FALLBACK_BYTES: Record<string, number> = {
  TypeScript: 650324,
  Java: 579384,
  Vue: 481138,
  JavaScript: 319841,
  Go: 122129,
  HTML: 102356,
  CSS: 80665,
  Makefile: 6930,
  Shell: 1435,
  Dockerfile: 1270,
  Python: 1059,
};

/** 2026-11-18 公开数据，接口失败时用于占位 */
export function fallbackGithubReadmeStats(): GithubReadmeStats {
  const stars = 13;
  const commits = 302;
  const pullRequests = 17;
  const issues = 55;
  const followers = 6;
  return {
    stars,
    commits,
    totalCommits: 748,
    pullRequests,
    issues,
    repos: 20,
    forks: 0,
    followers,
    rank: calculateGithubRank({
      commits,
      pullRequests,
      issues,
      stars,
      followers,
    }),
    topRepos: [
      {
        name: "_txt_",
        stars: 4,
        url: "https://github.com/RedCrazyGhost/_txt_",
      },
      {
        name: "MQTTZ",
        stars: 3,
        url: "https://github.com/RedCrazyGhost/MQTTZ",
      },
      {
        name: "Blog",
        stars: 2,
        url: "https://github.com/RedCrazyGhost/Blog",
      },
    ],
    languages: toDisplayLanguages(FALLBACK_BYTES),
  };
}

async function ghJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (!response.ok) {
    throw new Error(`GitHub ${response.status} ${url}`);
  }
  return (await response.json()) as T;
}

function gh<T>(path: string): Promise<T> {
  return ghJson(`${config.github.apiBaseUrl}${path}`);
}

async function mapPool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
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

async function fetchOwnedRepos(owner: string): Promise<GhRepo[]> {
  const all: GhRepo[] = [];
  for (let page = 1; page <= 5; page += 1) {
    const batch = await gh<GhRepo[]>(
      `/users/${encodeURIComponent(
        owner,
      )}/repos?per_page=100&type=owner&page=${page}`,
    );
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

function sinceOneYear(): string {
  const date = new Date();
  date.setFullYear(date.getFullYear() - 1);
  return date.toISOString().slice(0, 10);
}

async function searchTotal(path: string): Promise<number> {
  const data = await gh<GhSearch>(path);
  return data.total_count ?? 0;
}

function topStarredRepos(repos: GhRepo[], limit = 3): GithubTopRepo[] {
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

export async function fetchGithubReadmeStats(): Promise<GithubReadmeStats> {
  const owner = config.github.owner;
  const fallback = fallbackGithubReadmeStats();
  const [userResult, repos] = await Promise.all([
    gh<GhUser>(`/users/${encodeURIComponent(owner)}`).catch(() => null),
    fetchOwnedRepos(owner),
  ]);

  const stars = repos.reduce(
    (sum, repo) => sum + (repo.stargazers_count || 0),
    0,
  );
  const forks = repos.reduce((sum, repo) => sum + (repo.forks_count || 0), 0);
  const followers = userResult?.followers ?? fallback.followers;
  const sourceRepos = repos.filter((repo) => !repo.fork && repo.language);

  const langMaps = await mapPool(sourceRepos, 6, async (repo) => {
    try {
      return await ghJson<Record<string, number>>(repo.languages_url);
    } catch {
      return {};
    }
  });

  const bytesByName: Record<string, number> = {};
  for (const langMap of langMaps) {
    for (const [name, bytes] of Object.entries(langMap)) {
      bytesByName[name] = (bytesByName[name] ?? 0) + bytes;
    }
  }

  const since = sinceOneYear();
  const [commitsR, totalCommitsR, prsR, issuesR] = await Promise.allSettled([
    searchTotal(
      `/search/commits?q=${encodeURIComponent(
        `author:${owner} committer-date:>=${since}`,
      )}&per_page=1`,
    ),
    searchTotal(
      `/search/commits?q=${encodeURIComponent(`author:${owner}`)}&per_page=1`,
    ),
    searchTotal(
      `/search/issues?q=${encodeURIComponent(
        `author:${owner} type:pr`,
      )}&per_page=1`,
    ),
    searchTotal(
      `/search/issues?q=${encodeURIComponent(
        `author:${owner} type:issue`,
      )}&per_page=1`,
    ),
  ]);

  const commits =
    commitsR.status === "fulfilled" ? commitsR.value : fallback.commits;
  const pullRequests =
    prsR.status === "fulfilled" ? prsR.value : fallback.pullRequests;
  const issues =
    issuesR.status === "fulfilled" ? issuesR.value : fallback.issues;

  return {
    stars,
    commits,
    totalCommits:
      totalCommitsR.status === "fulfilled"
        ? totalCommitsR.value
        : fallback.totalCommits,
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
        : fallback.languages,
  };
}
