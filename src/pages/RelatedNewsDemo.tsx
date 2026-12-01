import { useEffect, useState } from "react";
import { demoArticles, discoverRelatedNews } from "./related-news-bfs";
import "./related-news-demo.css";

function nodeTitle(node: string) {
  const [kind, id] = node.split(":");
  return kind === "article" ? demoArticles.find(article => article.id === id)!.title : id;
}

export function RelatedNewsDemo() {
  const [start, setStart] = useState(demoArticles[0].id);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const trace = discoverRelatedNews(start);
  const revealed = trace.slice(0, step + 1);
  const finished = revealed.length === trace.length;
  const results = revealed.filter(entry => entry.distance > 0 && entry.node.startsWith("article:"));

  useEffect(() => {
    if (!playing || finished) return;
    const timer = window.setTimeout(() => setStep(previous => previous + 1), 550);
    return () => window.clearTimeout(timer);
  }, [playing, finished, step]);

  function reset() {
    setStep(0);
    setPlaying(false);
  }

  return (
    <div className="page related-demo">
      <header className="page-heading">
        <div>
          <div className="eyebrow">ALGORITHM LAB · CHIRON CASE STUDY</div>
          <h1>How BFS discovers related news</h1>
          <p>Breadth-first search follows shared companies and investors, showing the closest stories first.</p>
        </div>
      </header>
      <section className="panel related-demo-section" aria-label="How breadth-first search works">
        <h2>Article → organization → connected article</h2>
        <ol>
          <li>Start with one article and add it to a first-in, first-out queue.</li>
          <li>Visit its companies and investors, then the articles connected to those organizations.</li>
          <li>Finish each distance level before moving farther away. Remember visited nodes to avoid loops and duplicates.</li>
          <li>The first path to a story is its shortest connection in this unweighted graph.</li>
        </ol>
        <p>“Depth” means links from the starting article. BFS explores all nearby nodes before deeper ones. The starting Chiron headline is real. Every other headline and connection here is hypothetical teaching data, not reported Chiron activity. The live feature uses recorded connections from collected news.</p>
      </section>
      <p><a href="https://www.citybiz.co/article/938917/chiron-real-estate-eyes-1-2-billion-medical-portfolio-sale-acquires-365-million-senior-housing-portfolio/" target="_blank" rel="noreferrer">Starting headline source: citybiz ↗</a></p>
      <section className="panel related-demo-controls" aria-label="Search controls">
        <label htmlFor="related-start">Starting article</label>
        <select id="related-start" value={start} onChange={event => { setStart(event.target.value); reset(); }}>
          {demoArticles.map(article => <option key={article.id} value={article.id}>{article.title}</option>)}
        </select>
        <div className="related-demo-buttons">
          <button type="button" disabled={finished} onClick={() => setPlaying(value => !value)}>{playing && !finished ? "Pause" : "Run BFS"}</button>
          <button type="button" disabled={finished} onClick={() => { setPlaying(false); setStep(value => value + 1); }}>Next step</button>
          <button type="button" onClick={reset}>Reset</button>
        </div>
        <p>One real headline + five hypothetical articles · Search limited to 4 links</p>
      </section>
      <div className="related-demo-grid">
        <section className="panel related-demo-section">
          <h2>Traversal order</h2>
          <p role="status">{finished ? "Search complete" : `Exploring depth ${revealed.at(-1)?.distance ?? 0}`} · {revealed.length} nodes visited</p>
          <ol>
            {revealed.map(entry => <li key={entry.node}>
              <small>Depth {entry.distance} · {entry.node.startsWith("article:") ? "Article" : "Entity"}</small>
              <strong>{nodeTitle(entry.node)}</strong>
              {entry.via && <span>Reached from {nodeTitle(entry.via)}</span>}
            </li>)}
          </ol>
        </section>
        <section className="panel related-demo-section">
          <h2>Related articles</h2>
          {results.length === 0 && <p>{finished ? "This article has no connections to the other sample stories." : "Run BFS or advance one step to find related articles."}</p>}
          <ul>
            {results.map(entry => {
              const path = [entry.node];
              let parent = entry.via;
              while (parent) {
                path.unshift(parent);
                parent = trace.find(node => node.node === parent)?.via ?? null;
              }
              return <li key={entry.node}>
                <small>{entry.distance} links away</small>
                <strong>{nodeTitle(entry.node)}</strong>
                <span>{path.map(nodeTitle).join(" → ")}</span>
              </li>;
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
