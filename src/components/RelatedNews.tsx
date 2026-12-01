import {useEffect,useRef,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Link,useSearchParams} from 'react-router-dom';
import type {RelatedNewsResult} from '../../shared/related-news';
import {api} from '../api';
import {Panel} from './Common';
import {formatTime,usePreferences} from '../preferences';
export function RelatedNews({eventId,source}:{eventId:string;source?:{sourceName:string;url:string}}) {
  const [params]=useSearchParams();
  const automatic=params.get('related')==='1';
  const [requested,setRequested]=useState(false);
  const section=useRef<HTMLElement>(null);
  useEffect(()=>{
    if(!automatic)return;
    const frame=requestAnimationFrame(()=>{section.current?.scrollIntoView({block:'start'});section.current?.focus({preventScroll:true});});
    return ()=>cancelAnimationFrame(frame);
  },[automatic,eventId]);
  const {value}=usePreferences();
  const query=useQuery({queryKey:['related-news',eventId],queryFn:()=>api<RelatedNewsResult>(`/events/${encodeURIComponent(eventId)}/related`),enabled:requested||automatic,staleTime:300_000,refetchInterval:false});
  return <section id="related-news" aria-label="Related news" tabIndex={-1} ref={section} style={{scrollMarginTop:96}}><Panel title="Discover related news" eyebrow="COMPANIES & INVESTORS · BFS">
    {source&&<p><strong>Traceable source: </strong><a href={source.url} target="_blank" rel="noreferrer">{source.sourceName} ↗</a></p>}
    <p>Follow shared companies and investors across sectors. Closest connections appear first.</p>
    {!requested&&!automatic&&<button onClick={()=>setRequested(true)}>Discover related news</button>}
    {query.isFetching&&<p role="status">Finding connected stories…</p>}
    {query.isError&&<div role="alert"><p>Related news is temporarily unavailable. The rest of this report remains available.</p><button onClick={()=>void query.refetch()}>Try again</button></div>}
    {query.data&&<>
      <p><small>Searched {query.data.searched.toLocaleString()} collected events · up to {query.data.maxLinks} links · latest 1,000 events plus this report.</small></p>
      {query.data.items.length===0&&<p>No connected stories found in this search. Company or investor names may be missing from the recorded data.</p>}
      <ol className="related-news-results">
        {query.data.items.map(({story,distance,path})=><li key={story.id}>
          <small>{distance} links away</small>
          <h3><Link to={`/event/${encodeURIComponent(story.id)}?related=1#related-news`}>{story.headline}</Link></h3>
          <p><a href={story.url} target="_blank" rel="noreferrer">{story.sourceName} ↗</a> · {story.publishedAt?formatTime(story.publishedAt,value.timezone):'Publication date unavailable'}</p>
          <details><summary>Why connected?</summary><ol>{path.map((node,i)=><li key={i}>{node.kind==='article'?<Link to={`/event/${encodeURIComponent(node.id)}?related=1#related-news`}>{node.label}</Link>:<strong>{node.label}</strong>}</li>)}</ol></details>
        </li>)}
      </ol>
      {query.data.truncated&&<p>Showing the first 20 connected stories. Open a result to explore from there.</p>}
    </>}
    <div className="panel-bottom">Connections use recorded organization names, explicit headline mentions and selected known aliases. Missing names can hide connections; shared names do not confirm a deal or the accuracy of a report. This searches collected coverage, not the entire web.</div>
  </Panel></section>;
}
