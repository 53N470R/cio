export interface RelatedStory {
  id: string; headline: string; sourceName: string; url: string;
  publishedAt: string | null; investor: string | null; recipient: string | null;
}
export interface RelatedPathNode {kind: 'article' | 'entity'; id: string; label: string}
export interface RelatedNewsResult {
  items: {story: RelatedStory; distance: number; path: RelatedPathNode[]}[];
  searched: number; truncated: boolean; maxLinks: number; snapshotAt?: string;
}
const aliases: Record<string,string> = {
  adia:'abu dhabi investment authority', pif:'public investment fund',
  qia:'qatar investment authority', kia:'kuwait investment authority',
  kepler:'kepler communications',
};
function entityKey(name: string | null) {
  const cleaned=name?.split(/\s+(?:eyes|acquires|raises|invests|announces|secures|launches|backs|joins|opens)\b/i)[0];
  const normalized=cleaned?.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
  if(!normalized || /^(unknown|not identified|not confirmed|undisclosed|n\/a|none|null)$/.test(normalized))return;
  return aliases[normalized] ?? normalized;
}
// FIFO traversal: first discovery supplies the shortest unweighted connection.
export function relatedNews(start:RelatedStory, stories:RelatedStory[]):RelatedNewsResult {
  const byId=new Map(stories.map(s=>[s.id,s]));byId.set(start.id,start);
  const graph=new Map<string,Set<string>>(), nodes=new Map<string,RelatedPathNode>();
  const names=new Map<string,string>();
  for(const name of ['Intel','Microsoft','NVIDIA','BlackRock','Mubadala','Chiron Real Estate','Temasek','Aramco',...Object.keys(aliases),...Object.values(aliases),...[...byId.values()].flatMap(s=>[s.investor,s.recipient])]){
    const key=entityKey(name);if(key&&key.length>=3&&key.length<=100)names.set(name!.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' '),key);
  }
  const mentions=(headline:string)=>{
    const text=' '+headline.normalize('NFKC').toLowerCase().replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+/gu,' ').replace(/[^\p{L}\p{N}]+/gu,' ')+' ';
    return [...names.entries()].filter(([surface])=>text.includes(' '+surface.replace(/[^\p{L}\p{N}]+/gu,' ')+' ')).map(([,key])=>key);
  };
  for(const story of byId.values()) {
    const id='article:'+story.id;
    nodes.set(id,{kind:'article',id:story.id,label:story.headline});
    graph.set(id,new Set());
    for(const name of [story.investor,story.recipient,...mentions(story.headline)]) {
      const key=entityKey(name);if(!key)continue;
      const entity='entity:'+key;
      if(!nodes.has(entity))nodes.set(entity,{kind:'entity',id:key,label:name!.trim()});
      graph.get(id)!.add(entity);
      if(!graph.has(entity))graph.set(entity,new Set());
      graph.get(entity)!.add(id);
    }
  }
  const root='article:'+start.id;
  const queue=[{id:root,distance:0}], parents=new Map<string,string|null>([[root,null]]);
  const items:RelatedNewsResult['items']=[];let truncated=false;
  for(let head=0;head<queue.length;head++) {
    const current=queue[head];if(current.distance>=4)continue;
    for(const id of graph.get(current.id)??[]) {
      if(parents.has(id))continue;
      parents.set(id,current.id);const distance=current.distance+1;
      queue.push({id,distance});
      const node=nodes.get(id)!;
      if(node.kind==='article') {
        if(items.length===20){truncated=true;continue;}
        const path:RelatedPathNode[]=[];let pointer:string|null=id;
        while(pointer){path.unshift(nodes.get(pointer)!);pointer=parents.get(pointer)??null;}
        items.push({story:byId.get(node.id)!,distance,path});
      }
    }
  }
  return {items,searched:byId.size,truncated,maxLinks:4};
}
