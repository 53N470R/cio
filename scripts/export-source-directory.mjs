import {readFile,writeFile,mkdir,readdir,unlink} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../public/source-directory/',import.meta.url);
await mkdir(root,{recursive:true});
import {readActiveCatalogue} from './catalogue-input.mjs';
const sources=await readActiveCatalogue();
const files=[];
for(let offset=0;offset<sources.length;offset+=1000){
 const rows=sources.slice(offset,offset+1000),path=`active-sources-${String(files.length).padStart(3,'0')}.json`,body=JSON.stringify(rows)+'\n';
 await writeFile(new URL(path,root),body);
 files.push({path,count:rows.length,bytes:Buffer.byteLength(body),sha256:createHash('sha256').update(body).digest('hex')});
}
const keep=new Set(files.map(f=>f.path));
for(const file of await readdir(root))if(/^active-sources-\d{3}\.json$/.test(file)&&!keep.has(file))await unlink(new URL(file,root));
const manifest=JSON.parse(await readFile(new URL('../worker/catalogue-manifest.json',import.meta.url),'utf8'));
await writeFile(new URL('index.json',root),JSON.stringify({license:'ODbL-1.0',licenseUrl:'https://opendatacommons.org/licenses/odbl/1-0/',licenseFile:'LICENSE.txt',attribution:'CIO Atlas; derivative of InfoBubble World RSS Database, with GDELT, Tranco and Majestic credits. See ATTRIBUTION.txt.',attributionFile:'ATTRIBUTION.txt',scope:'Active topic-focused feed-directory metadata; historical discovery list is archive-index.json. Publisher content retains its own rights. Setup verification does not imply current production availability.',revision:manifest.revision,generation:manifest.generation,publishers:new Set(sources.map(s=>s.publisherId)).size,feeds:sources.length,files},null,2)+'\n');
console.log(JSON.stringify({directoryExportFiles:files.length,feeds:sources.length,publishers:new Set(sources.map(s=>s.publisherId)).size}));
