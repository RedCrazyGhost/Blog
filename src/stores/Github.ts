import { ref, computed } from "vue";
import { defineStore } from "pinia";
import { useMarkdownStore } from "./Markdown";
import router from "@/router";
import type { GithubConfig, GithubIssue } from "@/types/github";
import { GithubService, type IssueIndexItem } from "@/service/github";
import { handleError, formatError } from "@/utils/errorHandler";
import { logger } from "@/utils/logger";
import { config } from "@/config";

export const useGithubStore = defineStore("Github", () => {
  const m = useMarkdownStore();
  const currentPage = ref(1);
  const loading = ref(false);
  const error = ref<string | null>(null);
  const hasMore = ref(true);

  const Github = ref<GithubConfig>({
    owner: config.github.owner,
    repo: config.github.repo,
  });
  const githubService = new GithubService(Github.value);
  const issueIndex = ref<IssueIndexItem[] | null>(null);
  let issueIndexTask: Promise<IssueIndexItem[]> | null = null;
  let issueRequest = 0;

  async function ensureIssueIndex(): Promise<IssueIndexItem[]> {
    if (issueIndex.value) return issueIndex.value;
    if (!issueIndexTask) {
      issueIndexTask = githubService
        .listIssueIndex()
        .then((list) => {
          issueIndex.value = list;
          return list;
        })
        .catch((err) => {
          issueIndexTask = null;
          logger.error("获取文章索引失败:", handleError(err));
          return [];
        });
    }
    return issueIndexTask;
  }

  function adjacentIssues(number: number): {
    prev: IssueIndexItem | null;
    next: IssueIndexItem | null;
  } {
    const list = issueIndex.value ?? [];
    const index = list.findIndex((item) => item.number === number);
    if (index < 0) return { prev: null, next: null };
    return {
      prev: index > 0 ? list[index - 1] : null,
      next: index < list.length - 1 ? list[index + 1] : null,
    };
  }

  async function GetIssue(
    id: number,
    forceRefresh: boolean = false,
  ): Promise<void> {
    const request = ++issueRequest;
    try {
      loading.value = true;
      error.value = null;
      const issue = await githubService.getIssue(id, forceRefresh);
      if (request !== issueRequest) return;
      if (!issue) {
        error.value = "文章不存在";
        router.push({ name: "404" });
        return;
      }
      m.SetCurrentMarkdown(issue);
    } catch (err) {
      if (request !== issueRequest) return;
      const errorInfo = handleError(err);
      error.value = formatError(err);
      logger.error("获取文章失败:", errorInfo);
      router.push({ name: "404" });
    } finally {
      if (request === issueRequest) {
        loading.value = false;
      }
    }
  }

  async function GetIssues(
    page: number = currentPage.value,
    size: number = 10,
    forceRefresh: boolean = false,
  ): Promise<GithubIssue[]> {
    try {
      loading.value = true;
      error.value = null;

      // 首次加载（第一页）时，不强制刷新，允许使用缓存
      // 如果缓存中有数据，会先返回缓存，然后后台更新
      const issues = await githubService.getIssues(page, size, forceRefresh);

      if (issues.length > 0) {
        currentPage.value = page;
        // 将获取到的 issues 添加到 Markdown store（会自动按 number 降序排序）
        issues.forEach((issue) => {
          m.AddMarkdown({
            number: issue.number,
            body: issue.body,
            title: issue.title,
            created_at: issue.created_at,
            updated_at: issue.updated_at,
            labels: issue.labels.map((label) => ({
              id: label.id,
              name: label.name,
              color: label.color,
              description: label.description || "",
            })),
          });
        });
      }
      hasMore.value = githubService.getHasMore();
      return issues;
    } catch (err) {
      const errorInfo = handleError(err);
      error.value = formatError(err);
      logger.error("获取文章列表失败:", errorInfo);
      return [];
    } finally {
      hasMore.value = githubService.getHasMore();
      loading.value = false;
    }
  }

  const GetGithubRepo = computed(() => Github.value.repo);
  const GetGithubOwner = computed(() => Github.value.owner);

  function clearError() {
    error.value = null;
  }

  const getHasMore = computed(() => hasMore.value);
  const issueIndexReady = computed(() => issueIndex.value !== null);

  return {
    currentPage,
    loading,
    error,
    hasMore: getHasMore,
    issueIndexReady,
    GetGithubRepo,
    GetGithubOwner,
    GetIssues,
    GetIssue,
    ensureIssueIndex,
    adjacentIssues,
    clearError,
  };
});
