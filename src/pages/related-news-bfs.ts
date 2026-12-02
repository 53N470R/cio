// A fixed teaching subset of recorded /api/events/:id/related paths.
// Only the shared NVIDIA edges returned by that response are included.
export const demoSnapshot = {"at": "2026-12-02T01:58:41.679Z", "searched": 1000, "returned": 20, "truncated": true};
export const demoArticles = [
  {
    "id": "c2d7ec63e0e541f75b58edfb5fbc69b1",
    "title": "Nvidia and other AI stocks recover more of their losses as Wall Street’s winning streak hits 3 days",
    "entities": [
      "NVIDIA"
    ],
    "sourceName": "BNN Bloomberg",
    "url": "https://www.bnnbloomberg.ca/markets/dow-jones/2026/12/01/world-markets-are-mixed-after-technology-stocks-led-gains-on-wall-street/",
    "publishedAt": "2026-12-02T01:24:03.000Z"
  },
  {
    "id": "318206fb90b9baa1c66cc7afc83bdec8",
    "title": "Dow Jones Futures: Market Clears Key Level As Nvidia, Bloom Energy Lead AI Rebound",
    "entities": [
      "NVIDIA"
    ],
    "sourceName": "Investor's Business Daily",
    "url": "https://www.investors.com/market-trend/stock-market-today/dow-jones-futures-nvidia-bloom-energy-lead-ai-rebound-okta/",
    "publishedAt": "2026-12-01T21:43:43.000Z"
  },
  {
    "id": "8baa5afbe5fadc1a8366493c34be31b5",
    "title": "US stocks rally for third session on AI optimism, Nvidia gains amid Trump stake reports",
    "entities": [
      "NVIDIA"
    ],
    "sourceName": "Crypto Briefing",
    "url": "https://cryptobriefing.com/us-stocks-rally-for-third-session-on-ai-optimism-nvidia-gains-amid-trump-stake/",
    "publishedAt": "2026-12-01T21:29:43.000Z"
  },
  {
    "id": "e2a130a51bc7de4f3985d13e932f9cd1",
    "title": "Nvidia unveils Vera RTX PRO Server built to run thousands of AI agents at once",
    "entities": [
      "NVIDIA"
    ],
    "sourceName": "Crypto Briefing",
    "url": "https://cryptobriefing.com/nvidia-vera-rtx-pro-server-ai-agents/",
    "publishedAt": "2026-12-01T19:45:23.000Z"
  },
  {
    "id": "79397ac3c1447e6ea2def2c211f7afae",
    "title": "NVIDIA and AWS Bring Vera Rubin to General Availability on Amazon EC2, Advancing Agentic and Physical AI",
    "entities": [
      "NVIDIA"
    ],
    "sourceName": "NVIDIA Newsroom",
    "url": "https://blogs.nvidia.com/blog/aws-vera-rubin-general-availability-amazon-ec2-agentic-physical-ai/",
    "publishedAt": "2026-12-01T18:00:22.000Z"
  },
  {
    "id": "b44c4c3df736fc97cc0365040c3733bc",
    "title": "Siemens teams up with Nvidia and Stulz on 100MW integrated data center blueprint for hyperscale developers",
    "entities": [
      "NVIDIA"
    ],
    "sourceName": "DCD",
    "url": "https://www.datacenterdynamics.com/en/news/siemens-teams-up-with-nvidia-and-stulz-on-100mw-integrated-data-center-blueprint-for-hyperscale-developers/",
    "publishedAt": "2026-12-01T17:30:31.000Z"
  }
];

export type NewsConnection = {
  node: string;
  via: string | null;
  distance: number;
  queue?: string[];
};

export function discoverRelatedNews(startId: string, maxDistance = 4): NewsConnection[] {
  const graph = new Map<string, string[]>();
  for (const article of demoArticles) {
    const id = `article:${article.id}`;
    const entities = article.entities.map(name => `entity:${name}`);
    graph.set(id, entities);
    for (const entity of entities) {
      const articles = graph.get(entity) ?? [];
      articles.push(id);
      graph.set(entity, articles);
    }
  }

  const start = `article:${startId}`;
  if (!graph.has(start)) return [];
  const queue: NewsConnection[] = [{node:start, via:null, distance:0}];
  const visited = new Set([start]);
  const trace: NewsConnection[] = [];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    if (current.distance < maxDistance) {
    for (const neighbor of graph.get(current.node) ?? []) {
      if (visited.has(neighbor)) continue;
      visited.add(neighbor);
      queue.push({node:neighbor, via:current.node, distance:current.distance + 1});
    }
    }
    trace.push({...current, queue: queue.slice(head + 1).map(entry => entry.node)});
  }
  return trace;
}
