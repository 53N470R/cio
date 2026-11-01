import {readFile} from 'node:fs/promises';
export async function readCanonicalCatalogue(){
 const index=JSON.parse(await readFile(new URL('../worker/source-catalogue-index.json',import.meta.url),'utf8'));
 const archive=[];let baseCount=0;
 for(const path of index.files){
  if(!/^\.\/source-catalogue(?:\/world-\d{3})?\.json$/.test(path))throw Error('Invalid catalogue shard path');
  archive.push(...JSON.parse(await readFile(new URL('../worker/'+path,import.meta.url),'utf8')));
  if(path==='./source-catalogue.json')baseCount=archive.length;
 }
 try{archive.splice(baseCount,0,...JSON.parse(await readFile(new URL('../worker/topic-source-additions.json',import.meta.url),'utf8')))}catch(error){if(error.code!=='ENOENT')throw error}
 return archive;
}
export async function readActiveCatalogue(){
 const archive=await readCanonicalCatalogue();
 const selection=JSON.parse(await readFile(new URL('../worker/active-sources.json',import.meta.url),'utf8'));
 const ids=new Set(selection.sourceIds);
 if(ids.size!==selection.sourceIds.length)throw Error('Duplicate active source ID');
 const sources=archive.filter(s=>ids.has(s.id)).map(s=>selection.topicOnly && s.reliability!=='official' ? {...s,investmentOnly:true} : s);
 if(sources.length!==ids.size||new Set(sources.map(s=>s.publisherId)).size!==selection.publisherCount || !Number.isInteger(selection.publisherCount) || selection.publisherCount<=0)throw Error('Active catalogue publisher count must match its existing selected identities');
 return sources;
}
