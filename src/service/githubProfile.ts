import type { GithubReadmeStats } from "@/types/githubProfile";

/** 2026-11-18 公开数据，静态 JSON 不可用时用于占位 */
export function fallbackGithubReadmeStats(): GithubReadmeStats {
  return {
    stars: 13,
    commits: 302,
    totalCommits: 748,
    pullRequests: 17,
    issues: 55,
    repos: 20,
    forks: 0,
    followers: 6,
    rank: { level: "B-", percentile: 68.77584430447496 },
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
}
