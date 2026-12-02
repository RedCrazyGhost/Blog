export interface GithubLangStat {
  name: string;
  bytes: number;
  color: string;
}

export interface GithubTopRepo {
  name: string;
  stars: number;
  url: string;
}

/** anuraghazra/github-readme-stats 的等级。percentile 越小越高。 */
export interface GithubRank {
  level: string;
  percentile: number;
}

export interface GithubStatsSnapshotFile {
  generatedAt: string;
  stats: GithubReadmeStats;
}

/** 与 anuraghazra/github-readme-stats 统计卡、常用语言卡对应的数据 */
export interface GithubReadmeStats {
  stars: number;
  /** 近一年公开提交 */
  commits: number;
  /** 全部公开提交 */
  totalCommits: number;
  pullRequests: number;
  issues: number;
  repos: number;
  /** 仓库被 fork 的次数 */
  forks: number;
  followers: number;
  rank: GithubRank;
  topRepos: GithubTopRepo[];
  languages: GithubLangStat[];
}
