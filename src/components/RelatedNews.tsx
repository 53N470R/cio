import {useEffect,useRef,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Link,useSearchParams,useLocation} from 'react-router-dom';
import type {RelatedNewsResult} from '../../shared/related-news';
import {api} from '../api';
import {Panel} from './Common';
import {formatTime,usePreferences} from '../preferences';
export function RelatedNews({eventId,source}:{eventId:string;source?:{sourceName:string;url:string}}) {
  const [params]=useSearchParams();
  const location=useLocation();
  const automatic=params.get('related')==='1';
  const [requested,setRequested]=useState(false);
  const section=useRef<HTMLElement>(null);
  useEffect(()=>{
    if(!automatic||location.hash!=='#related-news')return;
    const frame=requestAnimationFrame(()=>{section.current?.scrollIntoView({block:'start'});section.current?.focus({preventScroll:true});});
    return ()=>cancelAnimationFrame(frame);
  },[automatic,eventId,location.key,location.hash]);
  const {value}=usePreferences();
  const query=useQuery({queryKey:['related-news',eventId],queryFn:()=>api<RelatedNewsResult>(`/events/${encodeURIComponent(eventId)}/related`),enabled:requested||automatic,staleTime:300_000,refetchInterval:false});
  return <section id="related-news" aria-label="Related news" tabIndex={-1} ref={section} style={{scrollMarginTop:96}}><Panel title="Related news" className="related-news-panel">
    <p>Stories connected through shared companies and investors.</p>
    {!requested&&!automatic&&<button className="news-action news-action-related" onClick={()=>setRequested(true)}>Find related stories</button>}
    {query.isFetching&&<p role="status">Finding connected stories…</p>}
    {query.isError&&<div role="alert"><p>Related news is temporarily unavailable. The rest of this report remains available.</p><button onClick={()=>void query.refetch()}>Try again</button></div>}
    {query.data&&<>
      {query.data.items.length>0&&<p className="related-news-count" role="status">{query.data.items.length} related {query.data.items.length===1?'story':'stories'} found</p>}
      {query.data.items.length===0&&<div className="related-news-empty" role="status">
        <h3>No related stories found in this search</h3>
        <p>We checked the latest {query.data.searched.toLocaleString()} collected articles. Older coverage or stories with missing company names may not appear.</p>
        <p>You can read this report or open its original source.</p>
        <div className="event-actions"><a className="news-action" href="#story-summary">Read story summary</a>{source&&<a className="news-action" href={source.url} target="_blank" rel="noreferrer">Open {source.sourceName}</a>}</div>
      </div>}
      <ol className="related-news-results">
        {query.data.items.map(({story,distance,path})=><li key={story.id}>
          <small>{distance===2?"Shared company or investor":"Connected through another story"}</small>
          <h3><Link to={`/event/${encodeURIComponent(story.id)}?related=1#related-news`}>{story.headline}</Link></h3>
          <p><a href={story.url} target="_blank" rel="noreferrer">{story.sourceName} ↗</a> · {story.publishedAt?formatTime(story.publishedAt,value.timezone):'Publication date unavailable'}</p>
          <details><summary>Why connected?</summary><ol>{path.map((node,i)=><li key={i}>{node.kind==='article'?<Link to={`/event/${encodeURIComponent(node.id)}?related=1#related-news`}>{node.label}</Link>:<strong>{node.label}</strong>}</li>)}</ol></details>
        </li>)}
      </ol>
      {query.data.truncated&&<p>Showing the first 20 connected stories. Open a result to explore from there.</p>}
    </>}
    <details className="related-news-method"><summary>How related stories are found</summary><p>We match recorded company and investor names, headline mentions, and known aliases within the latest 1,000 collected articles plus this report. We follow up to four connections and show up to 20 stories. This does not search the entire web or confirm the accuracy of a report.</p></details>
  </Panel></section>;
}
