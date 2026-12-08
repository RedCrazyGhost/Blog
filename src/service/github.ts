import { Cache } from "@/utils/cache";
import type { GithubConfig, GithubIssue, Label } from "@/types/github";
import type { MarkdownContent } from "@/types/markdown";
import { config } from "@/config";
import { logger } from "@/utils/logger";

const cache = new Cache<GithubIssue>("github", config.cache.defaultTTL);
const README_ISSUE = 1;

export interface IssueIndexItem {
  number: number;
  title: string;
}

interface CatalogItem {
  number: number;
  title: string;
  created_at: string;
  updated_at: string;
  labels: MarkdownContent["labels"];
  body: string | null;
}

export type CatalogArticle =
  | { source: "cdn"; body: string }
  | { source: "api" };

interface PostIndexFile {
  generated_at?: unknown;
  posts?: unknown;
}

export class GithubService {
  private config: GithubConfig;
  private hasMore: boolean;
  private catalog: CatalogItem[] | null = null;
  private catalogMode: "cdn" | "api" | null = null;
  private catalogTask: Promise<void> | null = null;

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

  async loadCatalog(forceRefresh: boolean = false): Promise<void> {
    if (!forceRefresh && this.catalogMode) return;
    if (!forceRefresh && this.catalogTask) return this.catalogTask;
    const task = this.buildCatalog();
    this.catalogTask = task;
    try {
      await task;
    } finally {
      if (this.catalogTask === task) this.catalogTask = null;
    }
  }

  getCatalogIndex(): IssueIndexItem[] | null {
    if (this.catalogMode !== "cdn" || !this.catalog) return null;
    return this.catalog.map(({ number, title }) => ({ number, title }));
  }

  /**
   * CDN 索引可用时返回当前页；索引失败时返回 null，调用方改走 GitHub API。
   */
  async getCatalogPage(
    page: number,
    size: number,
    forceRefresh: boolean = false,
  ): Promise<MarkdownContent[] | null> {
    await this.loadCatalog(forceRefresh);
    if (this.catalogMode !== "cdn" || !this.catalog) return null;

    const start = (page - 1) * size;
    const slice = this.catalog.slice(start, start + size);
    this.hasMore = start + size < this.catalog.length;

    return Promise.all(slice.map((item) => this.withBody(item)));
  }

  /**
   * 文章在 CDN 或增量结果里时直接给正文。
   * 索引不可用时返回 source api，由调用方按原来的单篇接口读取。
   * 索引里没有、单篇也不是仍开放的文章时返回 null。
   */
  async getCatalogArticle(
    id: number,
    forceRefresh: boolean = false,
  ): Promise<CatalogArticle | null> {
    await this.loadCatalog(forceRefresh);
    if (this.catalogMode !== "cdn" || !this.catalog) return { source: "api" };

    const item = this.catalog.find((post) => post.number === id);
    if (item) {
      const content = await this.withBody(item);
      return { source: "cdn", body: content.body };
    }

    try {
      const issue = await this.getIssue(id, forceRefresh);
      if (!this.isOpenArticle(issue)) return null;
      return { source: "cdn", body: issue.body ?? "" };
    } catch (error) {
      logger.error("CDN 未收录的文章读取失败:", error);
      return null;
    }
  }

  private async buildCatalog(): Promise<void> {
    let index: { generated_at: string; posts: CatalogItem[] };
    try {
      index = await this.fetchPostIndex();
    } catch (error) {
      logger.error("文章索引读取失败，改用 GitHub API:", error);
      this.catalog = null;
      this.catalogMode = "api";
      return;
    }

    let delta: GithubIssue[] = [];
    try {
      delta = await this.fetchIssueDelta(index.generated_at);
    } catch (error) {
      logger.error("文章增量读取失败，先使用已同步的索引:", error);
    }

    this.catalog = this.mergeCatalog(index.posts, delta);
    this.catalogMode = "cdn";
  }

  private async fetchPostIndex(): Promise<{
    generated_at: string;
    posts: CatalogItem[];
  }> {
    const response = await fetch(`${config.cdn.url}/posts/index.json`, {
      cache: "no-cache",
    });
    if (!response.ok) {
      throw new Error(`文章索引 ${response.status}`);
    }
    const data = (await response.json()) as PostIndexFile;
    if (typeof data.generated_at !== "string" || !Array.isArray(data.posts)) {
      throw new Error("文章索引格式无效");
    }
    const posts = data.posts.flatMap((post) => {
      const item = this.parseCatalogItem(post);
      return item ? [item] : [];
    });
    posts.sort((a, b) => b.number - a.number);
    return { generated_at: data.generated_at, posts };
  }

  private parseCatalogItem(value: unknown): CatalogItem | null {
    if (!value || typeof value !== "object") return null;
    const post = value as {
      number?: unknown;
      title?: unknown;
      created_at?: unknown;
      updated_at?: unknown;
      labels?: unknown;
    };
    if (
      typeof post.number !== "number" ||
      post.number === README_ISSUE ||
      typeof post.title !== "string" ||
      typeof post.created_at !== "string" ||
      typeof post.updated_at !== "string"
    ) {
      return null;
    }
    return {
      number: post.number,
      title: post.title,
      created_at: post.created_at,
      updated_at: post.updated_at,
      labels: this.normalizeLabels(post.labels),
      body: null,
    };
  }

  private async fetchIssueDelta(generatedAt: string): Promise<GithubIssue[]> {
    const collected: GithubIssue[] = [];
    let page = 1;
    while (true) {
      const issues = await this.request<GithubIssue[]>(
        `/repos/${this.config.owner}/${this.config.repo}/issues`,
        {
          creator: this.config.owner,
          state: "all",
          since: generatedAt,
          sort: "updated",
          direction: "desc",
          per_page: "100",
          page: String(page),
        },
      );
      collected.push(...issues);
      if (issues.length < 100) break;
      page += 1;
    }
    return collected;
  }

  private mergeCatalog(
    posts: CatalogItem[],
    delta: GithubIssue[],
  ): CatalogItem[] {
    const byNumber = new Map(posts.map((post) => [post.number, post]));
    for (const issue of delta) {
      if (issue.number === README_ISSUE || issue.pull_request) continue;
      if (issue.user?.login !== this.config.owner) continue;
      if (issue.state !== "open") {
        byNumber.delete(issue.number);
        continue;
      }
      const prev = byNumber.get(issue.number);
      const next = this.catalogItemFromIssue(issue);
      if (!prev || this.isNewer(issue.updated_at, prev.updated_at)) {
        byNumber.set(issue.number, next);
      }
    }
    return [...byNumber.values()].sort((a, b) => b.number - a.number);
  }

  private catalogItemFromIssue(issue: GithubIssue): CatalogItem {
    return {
      number: issue.number,
      title: issue.title,
      created_at: issue.created_at,
      updated_at: issue.updated_at,
      labels: this.normalizeLabels(issue.labels),
      body: issue.body ?? "",
    };
  }

  private isOpenArticle(issue: GithubIssue): boolean {
    return (
      issue.number !== README_ISSUE &&
      !issue.pull_request &&
      issue.state === "open" &&
      issue.user?.login === this.config.owner
    );
  }

  private isNewer(left: string, right: string): boolean {
    const a = Date.parse(left);
    const b = Date.parse(right);
    if (Number.isNaN(a) || Number.isNaN(b)) return left > right;
    return a > b;
  }

  private async withBody(item: CatalogItem): Promise<MarkdownContent> {
    if (item.body == null) {
      try {
        item.body = await this.fetchPostBody(item.number);
      } catch (error) {
        logger.error(`文章 ${item.number} 正文读取失败:`, error);
        try {
          const issue = await this.getIssue(item.number, true);
          item.body = issue.body ?? "";
        } catch (issueError) {
          logger.error(`文章 ${item.number} 改用 Issue 正文失败:`, issueError);
          item.body = "";
        }
      }
    }
    return {
      number: item.number,
      title: item.title,
      created_at: item.created_at,
      updated_at: item.updated_at,
      labels: item.labels,
      body: item.body,
    };
  }

  private async fetchPostBody(number: number): Promise<string> {
    const response = await fetch(`${config.cdn.url}/posts/${number}.md`, {
      cache: "no-cache",
    });
    if (!response.ok) {
      throw new Error(`文章正文 ${response.status}`);
    }
    return response.text();
  }

  private normalizeLabels(labels: unknown): MarkdownContent["labels"] {
    if (!Array.isArray(labels)) return [];
    return labels.flatMap((label) => {
      if (!label || typeof label !== "object") return [];
      const value = label as Partial<Label>;
      if (typeof value.name !== "string") return [];
      return [
        {
          id: typeof value.id === "number" ? value.id : 0,
          name: value.name,
          color: typeof value.color === "string" ? value.color : "",
          description: value.description || "",
        },
      ];
    });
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
