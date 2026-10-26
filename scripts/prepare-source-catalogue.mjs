import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const path=new URL('../worker/source-catalogue.json',import.meta.url);
const sources=JSON.parse(await readFile(path,'utf8'));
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
