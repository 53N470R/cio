import type {Database} from '../shared/database';
import {relatedNews, type RelatedStory} from '../shared/related-news';
const LIMIT=1000;
export async function discoverNews(db:Database,id:string,cache?:Cache,key?:Request) {
  const root=await db.prepare('SELECT record FROM events WHERE id=?').bind(id).first<{record:string}>();
  if(!root)return null;
  let snapshot:{stories:RelatedStory[];at:string}|undefined;
  if(cache&&key)try{const hit=await cache.match(key);if(hit)snapshot=await hit.json();}catch{/* Optional cache. */}
  if(!snapshot) {
    // Uses events_effective_time; never a count, text scan or per-node query.
    const rows=await db.prepare('SELECT record FROM events ORDER BY COALESCE(published_at,detected_at) DESC LIMIT ?').bind(LIMIT).all<{record:string}>();
    snapshot={stories:rows.results.map(r=>compact(JSON.parse(r.record))),at:new Date().toISOString()};
    if(cache&&key)try{await cache.put(key,new Response(JSON.stringify(snapshot),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=600'}}));}catch{/* Database remains usable without edge cache. */}
  }
  return {...relatedNews(compact(JSON.parse(root.record)),snapshot.stories),snapshotAt:snapshot.at};
}
function compact(s:RelatedStory):RelatedStory {
  return {id:s.id,headline:s.headline,sourceName:s.sourceName,url:s.url,publishedAt:s.publishedAt,investor:s.investor,recipient:s.recipient};
}
