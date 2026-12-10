import type { RepoDay } from "./index.ts";

/**
 * Reads the day repos from GitHub's public API. Counts only: no names, no messages, no private repos.
 * A token isn't needed for public repos, but without one GitHub allows about 60 requests an hour and this makes four per repo.
 */
export async function readRepos(org: string, skip: string[], since: string, token?: string): Promise<RepoDay[]> {
  const get = async (path: string): Promise<unknown> => {
    const response = await fetch(`https://api.github.com/${path}`, {
      headers: { accept: "application/vnd.github+json", "user-agent": "day29-collect", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    });
    if (response.status === 403 || response.status === 429) throw new Error("GitHub said slow down. Set GITHUB_TOKEN and run it again.");
    if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${path}`);
    return response.json();
  };
  const listed = (await get(`orgs/${org}/repos?type=public&per_page=100`)) as { name: string; created_at: string; default_branch: string; description: string | null }[];
  // A repo that was renamed by starting again leaves an empty one behind, marked as superseded.
  const repos = listed.filter((repo) => !skip.includes(repo.name) && repo.created_at.slice(0, 10) >= since && !/^superseded/i.test(repo.description ?? ""));
  const days: RepoDay[] = [];
  for (const repo of repos) {
    const created = repo.created_at.slice(0, 10);
    const base = `repos/${org}/${repo.name}`;
    const [commits, pulls, languages, tree] = await Promise.all([
      get(`${base}/commits?since=${created}T00:00:00Z&until=${created}T23:59:59Z&per_page=100`) as Promise<unknown[]>,
      get(`${base}/pulls?state=closed&per_page=100`) as Promise<{ merged_at: string | null }[]>,
      get(`${base}/languages`) as Promise<Record<string, number>>,
      get(`${base}/git/trees/${repo.default_branch}?recursive=1`) as Promise<{ tree: { path: string; type: string }[] }>,
    ]);
    days.push({
      created,
      landed: commits.length,
      viaPr: Math.min(commits.length, pulls.filter((pull) => pull.merged_at?.slice(0, 10) === created).length),
      packages: Math.max(1, tree.tree.filter((file) => file.type === "blob" && /(^|\/)(package\.json|pubspec\.yaml)$/.test(file.path)).length),
      bytes: Object.values(languages).reduce((sum, size) => sum + size, 0),
    });
  }
  return days;
}
