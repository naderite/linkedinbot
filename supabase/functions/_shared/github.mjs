import { normalizeGithubCommit, sevenDaysAgo } from "./core.mjs";
import { parseRepos } from "./config.mjs";

export async function fetchRecentGithubActivity(env, fetchImpl = fetch, now = new Date()) {
  const repos = parseRepos(env.GITHUB_REPOS);
  if (!env.GITHUB_TOKEN || repos.length === 0) {
    return {
      skipped: true,
      reason: "GitHub token or repository list is not configured.",
      rows: [],
    };
  }

  const since = sevenDaysAgo(now);
  const rows = [];

  for (const repo of repos) {
    const url = new URL(`https://api.github.com/repos/${repo}/commits`);
    url.searchParams.set("since", since);
    url.searchParams.set("per_page", "30");

    const response = await fetchImpl(url, {
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${env.GITHUB_TOKEN}`,
        "x-github-api-version": "2022-11-28",
      },
    });

    if (!response.ok) {
      const error = new Error(`GitHub commit fetch failed for ${repo}: ${response.status}`);
      error.status = response.status;
      throw error;
    }

    const commits = await response.json();
    rows.push(...commits.map((commit) => normalizeGithubCommit(repo, commit)));
  }

  return { skipped: false, reason: null, rows };
}

