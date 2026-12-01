export const demoArticles = [
  { id: "funding", title: "Chiron Real Estate Eyes $1.2 Billion Medical Portfolio Sale, Acquires $365 Million Senior Housing Portfolio", entities: ["Chiron Real Estate"] },
  { id: "grid", title: "Hypothetical: another article mentions Chiron Real Estate", entities: ["Chiron Real Estate"] },
  { id: "logistics", title: "Hypothetical: an article mentions Chiron Real Estate and Demo Investor", entities: ["Chiron Real Estate", "Demo Investor"] },
  { id: "terminal", title: "Hypothetical: another article mentions Demo Investor", entities: ["Demo Investor"] },
  { id: "round", title: "Hypothetical: a second article mentions both organizations", entities: ["Demo Investor", "Chiron Real Estate"] },
  { id: "unrelated", title: "Hypothetical: an unrelated company announcement", entities: ["Unrelated Demo Company"] },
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
