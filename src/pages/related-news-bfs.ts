export const demoArticles = [
  { id: "funding", title: "Harbor Grid raises funding from Cedar Capital", entities: ["Harbor Grid", "Cedar Capital"] },
  { id: "grid", title: "Harbor Grid expands its battery storage network", entities: ["Harbor Grid"] },
  { id: "logistics", title: "Cedar Capital backs Meridian Logistics", entities: ["Cedar Capital", "Meridian Logistics"] },
  { id: "terminal", title: "Meridian Logistics opens a new freight terminal", entities: ["Meridian Logistics"] },
  { id: "round", title: "Cedar Capital joins Harbor Grid’s follow-on round", entities: ["Cedar Capital", "Harbor Grid"] },
  { id: "unrelated", title: "Summit Foods opens a new processing plant", entities: ["Summit Foods"] },
];

export type NewsConnection = {
  node: string;
  via: string | null;
  distance: number;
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
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    if (current.distance >= maxDistance) continue;
    for (const neighbor of graph.get(current.node) ?? []) {
      if (visited.has(neighbor)) continue;
      visited.add(neighbor);
      queue.push({node:neighbor, via:current.node, distance:current.distance + 1});
    }
  }
  return queue;
}
