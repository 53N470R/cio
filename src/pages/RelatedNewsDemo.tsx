import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { demoArticles, demoSnapshot, discoverRelatedNews } from "./related-news-bfs";
import "./related-news-demo.css";

const nodeTitle = (node: string) => node.startsWith('article:')
  ? demoArticles.find(article => 'article:'+article.id === node)?.title ?? node
  : node.slice('entity:'.length);
const nodeCode = (node: string) => node.startsWith('article:')
  ? 'A'+demoArticles.findIndex(article => 'article:'+article.id === node)
  : 'NVIDIA';

export function RelatedNewsDemo() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const start = demoArticles[0];
  const trace = discoverRelatedNews(start.id);
  const visited = trace.slice(0, step);
  const current = visited.at(-1);
  const finished = step >= trace.length;
  const queue = current?.queue ?? ['article:'+start.id];
  const results = visited.filter(entry => entry.distance > 0 && entry.node.startsWith('article:'));

  useEffect(() => {
    if (!playing || finished) return;
    const timer = window.setTimeout(() => setStep(previous => previous + 1), 1100);
    return () => window.clearTimeout(timer);
  }, [playing, finished, step]);

  return <div className="page related-demo">
    <header className="page-heading"><div>
      <div className="eyebrow">ALGORITHM LAB · NVIDIA CASE STUDY</div>
      <h1>How BFS discovers related news</h1>
      <p>Follow one collected Nvidia story through its organization node to related articles.</p>
    </div></header>
    <section className="panel related-demo-section">
      <h2>Start with this article · A0</h2>
      <p className="demo-start-title">{start.title}</p>
      <p><a href={start.url} target="_blank" rel="noreferrer">Original source: {start.sourceName}</a> · <Link to={`/event/${start.id}?related=1`}>View current related news</Link></p>
      <p>This fixed demo uses six collected article records and their recorded NVIDIA connections from {new Date(demoSnapshot.at).toISOString().slice(0,10)}. The related-news response returned 20 stories from {demoSnapshot.searched.toLocaleString()} searched events and indicated more matches. Five results are selected here to keep the graph readable. Collected headlines are source records, not independently verified claims.</p>
    </section>
    <section className="panel related-demo-section" aria-label="News connection graph">
      <h2>The graph</h2>
      <p>Article nodes: rectangles · Organization node: circle · Every edge costs 1</p>
      <div className="demo-graph">
        <div className="demo-graph-column"><small>0 hops · cost 0</small><div className={`demo-graph-article ${visited.some(n=>n.node==='article:'+start.id)?'demo-visited':''}`}>A0<br/>Selected Nvidia story</div></div>
        <span className="demo-edge" aria-label="connected to">—</span>
        <div className="demo-graph-column"><small>1 hop · cost 1</small><div className={`demo-graph-entity ${visited.some(n=>n.node==='entity:NVIDIA')?'demo-visited':''}`}>NVIDIA</div></div>
        <span className="demo-edge" aria-label="connected to">—</span>
        <div className="demo-graph-column demo-graph-leaves"><small>2 hops · cost 2</small>{demoArticles.slice(1).map((a,i)=><div key={a.id} className={`demo-graph-article ${visited.some(n=>n.node==='article:'+a.id)?'demo-visited':''}`}><b>A{i+1}</b> · {a.sourceName}</div>)}</div>
      </div>
      <p>Every article A1–A5 connects to NVIDIA. All five are two hops from A0. This subset contains no recorded 3- or 4-hop nodes; the four-hop limit is a ceiling, not a required search depth.</p>
    </section>
    <section className="panel related-demo-controls" aria-label="BFS controls">
      <div className="related-demo-buttons">
        <button type="button" disabled={finished} onClick={()=>setPlaying(v=>!v)}>{playing&&!finished?'Pause':'Run BFS'}</button>
        <button type="button" disabled={finished} onClick={()=>{setPlaying(false);setStep(v=>v+1)}}>Next step</button>
        <button type="button" onClick={()=>{setPlaying(false);setStep(0)}}>Reset</button>
      </div>
      <p role="status" aria-live="polite">{finished?'Traversal complete':current?`Processed ${nodeCode(current.node)} · ${current.distance} hops · cost ${current.distance}`:'Ready · A0 is first in the queue'} · {visited.length} nodes processed</p>
      <div className="demo-queue"><strong>Queue · front first</strong><div>{queue.length?queue.map(node=><span className="demo-queue-node" key={node}>{nodeCode(node)}</span>):'Empty — search complete'}</div></div>
      <p>FIFO means first in, first out. A node is marked discovered when queued, so it cannot enter twice. Each step processes the front node and adds its undiscovered neighbors at the back.</p>
    </section>
    <div className="related-demo-grid">
      <section className="panel related-demo-section"><h2>Traversal order</h2>
        {!visited.length&&<p>Choose Next step to process A0.</p>}
        <ol>{visited.map(entry=><li key={entry.node}><small>{nodeCode(entry.node)} · {entry.node.startsWith('article:')?'Article':'Organization'} · {entry.distance} hops · cost {entry.distance}</small><strong>{nodeTitle(entry.node)}</strong>{entry.via&&<span>Reached from {nodeCode(entry.via)}</span>}</li>)}</ol>
      </section>
      <section className="panel related-demo-section"><h2>Related articles</h2>
        {!results.length&&<p>Results appear as related article nodes are processed.</p>}
        <ol>{results.map(entry=>{const article=demoArticles.find(a=>'article:'+a.id===entry.node)!;return <li key={entry.node}><small>{nodeCode(entry.node)} · 2 hops · cost 2</small><strong>{article.title}</strong><span>A0 → NVIDIA → {nodeCode(entry.node)}</span><a href={article.url} target="_blank" rel="noreferrer">{article.sourceName}</a> · <Link to={`/event/${article.id}`}>Open report</Link></li>})}</ol>
      </section>
    </div>
    <section className="panel related-demo-section"><h2>What BFS guarantees</h2><p>The queue processes nearby nodes before farther ones. With every edge costing 1, the first discovered path is shortest. Visited tracking prevents cycles; parent records explain the connection. Equal-hop articles follow traversal order, not a separate relevance score. A shared company does not mean every story covers the same market event.</p><p>The production search allows up to four hops and returns up to 20 articles. This teaching graph is a fixed subset of recorded paths, not the complete live graph. Traversal costs O(V + E) time; its queue, visited set, and parent records use O(V) space.</p></section>
  </div>;
}
