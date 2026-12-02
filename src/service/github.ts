import { Cache } from "@/utils/cache";
import type { GithubConfig, GithubIssue } from "@/types/github";
import { config } from "@/config";
import { logger } from "@/utils/logger";

const cache = new Cache<GithubIssue>("github", config.cache.defaultTTL);

export interface IssueIndexItem {
  number: number;
  title: string;
}

export class GithubService {
  private config: GithubConfig;
  private hasMore: boolean;

  constructor(serviceConfig: GithubConfig) {
    this.config = serviceConfig;
    this.hasMore = true;
  }

  getHasMore(): boolean {
    return this.hasMore;
  }

  async getIssue(
    id: number,
    forceRefresh: boolean = false,
  ): Promise<GithubIssue> {
    if (!forceRefresh) {
      const cachedIssue = cache.get(String(id));
      if (cachedIssue) {
        return cachedIssue as GithubIssue;
      }
    }

    const issue = await this.request<GithubIssue>(
      `/repos/${this.config.owner}/${this.config.repo}/issues/${id}`,
    );
    cache.set(String(id), issue);
    return issue;
  }

  async listIssueIndex(): Promise<IssueIndexItem[]> {
    const pageSize = 100;
    const collected: GithubIssue[] = [];
    let page = 1;

    while (true) {
      const issues = await this.request<GithubIssue[]>(
        `/repos/${this.config.owner}/${this.config.repo}/issues`,
        {
          creator: this.config.owner,
          state: "open",
          per_page: String(pageSize),
          page: String(page),
        },
      );

      issues.forEach((issue) => {
        cache.set(String(issue.number), issue);
        collected.push(issue);
      });

      if (issues.length < pageSize) break;
      page += 1;
    }

    return collected
      .map((issue) => ({ number: issue.number, title: issue.title }))
      .sort((a, b) => b.number - a.number);
  }

  async getIssues(
    currentPackage: number,
    size: number = 10,
    forceRefresh: boolean = false,
  ): Promise<GithubIssue[]> {
    if (currentPackage === 1 && !forceRefresh) {
      const cachedIssues = this.getCachedIssues(size);
      if (cachedIssues.length > 0) {
        this.fetchIssuesFromAPI(currentPackage, size).catch((err) => {
          logger.error("后台更新最新数据失败:", err);
        });
        return cachedIssues;
      }
    }

    return await this.fetchIssuesFromAPI(currentPackage, size);
  }

  private getCachedIssues(size: number): GithubIssue[] {
    const allCached = cache.getAll() as GithubIssue[];
    if (allCached.length === 0) {
      return [];
    }

    const sorted = allCached.sort((a, b) => b.number - a.number);
    return sorted.slice(0, size);
  }

  private async fetchIssuesFromAPI(
    page: number,
    size: number,
  ): Promise<GithubIssue[]> {
    if (page === 1) {
      this.hasMore = true;
    }
    try {
      const issues = await this.request<GithubIssue[]>(
        `/repos/${this.config.owner}/${this.config.repo}/issues`,
        {
          creator: this.config.owner,
          state: "open",
          per_page: String(size),
          page: String(page),
        },
      );

      if (issues.length < size || issues.length === 0) {
        this.hasMore = false;
      }

      issues.forEach((issue) => {
        cache.set(String(issue.number), issue);
      });

      return issues;
    } catch (error) {
      logger.error("获取 issues 失败:", error);
      throw error;
    }
  }

  private async request<T>(
    path: string,
    params?: Record<string, string>,
  ): Promise<T> {
    const url = new URL(`${config.github.apiBaseUrl}${path}`);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, value);
      }
    }
    const response = await fetch(url, {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
    if (!response.ok) {
      throw new Error(`GitHub ${response.status} ${url.pathname}`);
    }
    return (await response.json()) as T;
  }
}
