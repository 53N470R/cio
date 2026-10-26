import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const index=JSON.parse(await readFile(new URL('../worker/source-catalogue-index.json',import.meta.url),'utf8'));
const sources=[];
for(const file of index.files){
  if(!/^\.\/source-catalogue(?:\/world-\d{3})?\.json$/.test(file))throw Error('Invalid catalogue shard path');
  sources.push(...JSON.parse(await readFile(new URL('../worker/'+file,import.meta.url),'utf8')));
}
// The canonical metadata/export stays complete. The runtime shares policy and
// discovery strings instead of repeating them in tens of thousands of literals.
const world=sources.filter(source=>source.investmentOnly);
const base=sources.filter(source=>!source.investmentOnly);
if(base.length!==JSON.parse(await readFile(new URL('../worker/source-catalogue.json',import.meta.url),'utf8')).length)throw Error('Unexpected non-world catalogue shard');
const runtimeRoot=new URL('../worker/source-runtime/',import.meta.url);await mkdir(runtimeRoot,{recursive:true});
const variable=['id','publisherId','name','url','website','verifiedAt','discoveryUrl'];
const defaults=Object.fromEntries(Object.entries(world[0]??{}).filter(([key])=>!variable.includes(key)));
const discoveries=[],discoveryIds=new Map();
const imports=['import type {SourceDefinition} from "../shared/types";','import base from "./source-catalogue.json";','import discoveries from "./source-runtime/discoveries.json";'];
const expansions=[];
for(let start=0;start<world.length;start+=1000){
 const rows=world.slice(start,start+1000).map(source=>{
  if(JSON.stringify(Object.fromEntries(Object.entries(source).filter(([key])=>!variable.includes(key))))!==JSON.stringify(defaults))throw Error('World runtime defaults differ; review the compact format before publishing');
  if(!variable.every(key=>typeof source[key]==='string'))throw Error('Invalid world runtime string field');
  let discovery=discoveryIds.get(source.discoveryUrl);if(discovery===undefined){discovery=discoveries.length;discoveries.push(source.discoveryUrl);discoveryIds.set(source.discoveryUrl,discovery);}
  return [source.id,source.publisherId,source.name,source.url,source.website,source.verifiedAt,discovery];
 });
 const n=expansions.length,file=`world-${String(n).padStart(3,'0')}.json`;
 await writeFile(new URL(file,runtimeRoot),JSON.stringify(rows)+'\n');
 imports.push(`import world${n} from "./source-runtime/${file}";`);expansions.push(`...expand(world${n})`);
}
await writeFile(new URL('discoveries.json',runtimeRoot),JSON.stringify(discoveries)+'\n');
const module=imports.join('\n')+`\nconst defaults=${JSON.stringify(defaults)} as const;\ntype Row=[string,string,string,string,string,string,number];\nconst expand=(rows:unknown):SourceDefinition[]=>(rows as Row[]).map(r=>({id:r[0],publisherId:r[1],name:r[2],url:r[3],website:r[4],discoveryUrl:discoveries[r[6]],verifiedAt:r[5],...defaults} as SourceDefinition));\nexport default [...base,${expansions.join(',')}];\n`;
await writeFile(new URL('../worker/source-catalogue.ts',import.meta.url),module);
if(!sources.length||new Set(sources.map(s=>s.id)).size!==sources.length||new Set(sources.map(s=>s.url)).size!==sources.length)throw Error('Catalogue must contain unique source IDs and endpoints');
const hash=s=>createHash('sha256').update(s).digest('hex');
const revision=hash(JSON.stringify({registrationVersion:3,sources}));
const manifestPath=new URL('../worker/catalogue-manifest.json',import.meta.url);
let previous;try{previous=JSON.parse(await readFile(manifestPath,'utf8'))}catch{}
const chunks=[];let start=0;
while(start<sources.length){let end=start,bytes=2;while(end<sources.length&&end-start<250){const size=Buffer.byteLength(JSON.stringify(sources[end]),'utf8')+(end>start?1:0);if(size>250000)throw Error('One source exceeds catalogue staging size limit');if(end>start&&bytes+size>180000)break;bytes+=size;end++;}const payload=JSON.stringify(sources.slice(start,end));chunks.push({id:chunks.length,start,end,count:end-start,hash:hash(payload)});start=end;}
const generation=previous?.revision===revision?previous.generation:(previous?.generation??0)+1;
const manifest={generation,revision,count:sources.length,chunks};
await writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({catalogueRevision:revision,generation,feeds:sources.length,chunks:chunks.length,maxChunkBytes:Math.max(...chunks.map(c=>Buffer.byteLength(JSON.stringify(sources.slice(c.start,c.end)))))}));
const requestedFiles=['../shared/middle-east-publishers.json','../shared/institution-publishers.json'];
const requested=new Set();
for(const file of requestedFiles)for(const publisher of JSON.parse(await readFile(new URL(file,import.meta.url),'utf8')))for(const id of publisher.sourceIds)requested.add(id);
const {REQUIRED_PUBLISHERS}=await import(new URL('../shared/required-publishers.ts',import.meta.url));
const domains=new Set(REQUIRED_PUBLISHERS.map(p=>p.domain));
for(const source of sources)if(domains.has(new URL(source.website).hostname.replace(/^www\./,'')))requested.add(source.id);
await writeFile(new URL('../shared/requested-source-ids.json',import.meta.url),JSON.stringify([...requested].sort(),null,2)+'\n');
