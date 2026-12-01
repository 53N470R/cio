import {databaseFor} from '../worker/database';
import {newsLanguage} from '../shared/english-news';
const db=databaseFor({DATABASE_PROVIDER:'turso',TURSO_DATABASE_URL:process.env.TURSO_DATABASE_URL,TURSO_AUTH_TOKEN:process.env.TURSO_AUTH_TOKEN} as any);
const records=await db.prepare('SELECT id,headline,summary,record FROM articles LIMIT 10000').all<{id:string;headline:string;summary:string;record:string}>();
const translations=await db.prepare('SELECT headline,summary,original_language FROM news_translations WHERE original_language IS NOT NULL').all<any>();
const languages=new Map(translations.results.map(r=>[JSON.stringify([r.headline,r.summary]),r.original_language]));
const badArticles=records.results.filter(r=>{const item=JSON.parse(r.record);return newsLanguage({...item,originalLanguage:item.originalLanguage??languages.get(JSON.stringify([r.headline,r.summary]))})==='other';}).map(r=>r.id);
const events=await db.prepare('SELECT id,record FROM events LIMIT 10000').all<{id:string;record:string}>();
const badEvents=events.results.filter(r=>{const item=JSON.parse(r.record);return newsLanguage({...item,originalLanguage:item.originalLanguage??languages.get(JSON.stringify([item.headline,item.summary??'']))})==='other';}).map(r=>r.id);
const articleIds=JSON.stringify(badArticles),eventIds=JSON.stringify(badEvents);
const eventCondition='IN (SELECT value FROM json_each(?))';
const tables=[['event_sources',`event_id ${eventCondition} OR article_id ${eventCondition}`,[eventIds,articleIds]],...['event_domains','event_entities','event_timelines','notifications','bookmarks'].map(t=>[t,`event_id ${eventCondition}`,[eventIds]]),['events',`id ${eventCondition}`,[eventIds]],['articles',`id ${eventCondition}`,[articleIds]]] as [string,string,string[]][];
const statements=[];
for(const [table,condition,args] of tables){
 statements.push(db.prepare(`CREATE TABLE IF NOT EXISTS english_cleanup_backup_${table} AS SELECT * FROM ${table} WHERE 0`));
 statements.push(db.prepare(`INSERT INTO english_cleanup_backup_${table} SELECT * FROM ${table} WHERE ${condition}`).bind(...args));
 statements.push(db.prepare(`DELETE FROM ${table} WHERE ${condition}`).bind(...args));
}
// Retain a recoverable copy before removing generated caches and translation data.
for(const table of ['daily_briefs','news_translations']){
 statements.push(db.prepare(`CREATE TABLE IF NOT EXISTS english_cleanup_backup_${table} AS SELECT * FROM ${table} WHERE 0`));
 statements.push(db.prepare(`INSERT INTO english_cleanup_backup_${table} SELECT * FROM ${table}`));
 statements.push(db.prepare(`DELETE FROM ${table}`));
}
await db.batch(statements);
console.log(JSON.stringify({removedNonEnglishArticles:badArticles.length,removedNonEnglishEvents:badEvents.length,backedUp:true,privateNotesUntouched:true}));
