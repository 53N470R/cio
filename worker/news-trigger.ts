import type {Env} from '../shared/types';

// The existing minute cron only makes GitHub requests at 09:00, 09:10 and
// 09:20 IST. Fetching/parsing remains in the bounded GitHub runner.
export function isNewsTriggerTime(at: number): boolean {
  const date = new Date(at);
  return date.getUTCHours() === 3 && [30, 40, 50].includes(date.getUTCMinutes());
}

export async function triggerDailyNews(env: Pick<Env, 'GITHUB_NEWS_TRIGGER_TOKEN'>, at: number, request: typeof fetch = fetch): Promise<void> {
  if (!isNewsTriggerTime(at)) return;
  if (!env.GITHUB_NEWS_TRIGGER_TOKEN) {
    console.error('Daily news trigger missing GitHub credential');
    return;
  }
  const base = 'https://api.github.com/repos/53N470R/cio/actions/workflows/news-refresh.yml';
  const headers = {
    Authorization: `Bearer ${env.GITHUB_NEWS_TRIGGER_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'CIO-Atlas-News-Scheduler',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  try {
    const response = await request(`${base}/runs?branch=main&per_page=10`, {headers, signal: AbortSignal.timeout(10000)});
    if (!response.ok) throw Error('Run lookup failed');
    const data = await response.json() as {workflow_runs: {created_at: string; status: string; conclusion: string | null}[]};
    if (!Array.isArray(data.workflow_runs)) throw Error('Invalid run lookup');
    const boundary = new Date(at); boundary.setUTCHours(3, 30, 0, 0);
    // Never queue another job behind an active run, or repeat today's success.
    if (data.workflow_runs.some(run => run.status !== 'completed' ||
      (Date.parse(run.created_at) >= boundary.getTime() && run.conclusion === 'success'))) return;
    const dispatch = await request(`${base}/dispatches`, {
      method: 'POST', headers: {...headers, 'Content-Type': 'application/json'},
      body: JSON.stringify({ref: 'main'}), signal: AbortSignal.timeout(10000),
    });
    if (dispatch.status !== 204) throw Error('Dispatch failed');
    console.log('Daily news workflow dispatched');
  } catch {
    // No upstream response bodies or credential-bearing errors enter logs.
    console.error('Daily news trigger failed; next bounded retry or GitHub schedule remains available');
  }
}
