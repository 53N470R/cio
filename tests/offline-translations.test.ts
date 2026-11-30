import test from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from './helpers/sqlite';
import {queueTranslations} from '../worker/translations';
import {runOfflineTranslations} from '../scripts/offline-news-translations';
test('offline translation checkpoints valid results without consuming or resetting the Cloudflare budget',async()=>{
 const db=testDatabase();await queueTranslations(db,[{headline:'صندوق يستثمر 50 مليون دولار',summary:'',originalLanguage:'ar'},{headline:'صندوق يستثمر 60 مليون دولار',summary:'',originalLanguage:'ar'}]);
 await db.prepare("INSERT INTO rate_limits(key,window,count) VALUES('news-translation-budget',20787,8000)").run();
 const result=await runOfflineTranslations(db,async rows=>rows.map(r=>({id:r.id,language:'ar',headline:r.headline.includes('50')?'Fund invests 50 million dollars':'Fund invests 600 million dollars',summary:''})));
 assert.equal(result.processed,1);assert.equal(result.rejected,1);
 assert.equal(await db.prepare("SELECT count FROM rate_limits WHERE key='news-translation-budget'").first('count'),8000);
 assert.equal(await db.prepare("SELECT COUNT(*) n FROM news_translations WHERE state='pending'").first('n'),1);
 assert.equal(await db.prepare("SELECT COUNT(*) n FROM leases WHERE id='news-translation-offline'").first('n'),0);
});
test('an absent offline model result leaves its original pending',async()=>{
 const db=testDatabase();await queueTranslations(db,[{headline:'صندوق يستثمر 50 مليون دولار',summary:'',originalLanguage:'ar'}]);
 const result=await runOfflineTranslations(db,async()=>[]);assert.equal(result.processed,0);assert.equal(result.rejected,1);
 assert.equal(await db.prepare("SELECT state FROM news_translations").first('state'),'pending');
});
