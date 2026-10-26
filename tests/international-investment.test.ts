import test from 'node:test';
import assert from 'node:assert/strict';
import {parseFeed,extractEvent} from '../worker/intelligence';
async function event(headline:string){const [article]=await parseFeed(`<rss><channel><item><title>${headline}</title><link>https://example.org/international-news</link><pubDate>Mon, 26 Oct 2026 04:00:00 GMT</pubDate></item></channel></rss>`,{id:'international-fixture',name:'Example International Publisher',excerptMaxCharacters:0,directHeadlineLink:true},'2026-10-26T06:00:00Z');return extractEvent(article);}
test('international financial terms retain original headlines and never fabricate money or transaction status',async()=>{
 for(const [headline,domain] of [['آفاق الأسهم الخاصة','private-equity'],['نمو رأس المال الجريء','venture-capital'],['家族办公室发布投资报告','family-offices'],['تقرير حول الائتمان الخاص','private-credit'],['Le marché du capital-risque en Europe','venture-capital'],['Expansión del fondo soberano','sovereign-wealth'],['Neue Investitionen in Fabriken','capital-flows'],['निवेश पर नया अध्ययन','capital-flows'],['Новые венчурные инвестиции','venture-capital'],['プライベート・クレジットの見通し','private-credit'],['민간 투자 현황','capital-flows']]){
  const e=await event(headline);assert.ok(e,headline);assert.equal(e.headline,headline);assert.ok(e.domains.includes(domain),headline);assert.equal(e.amount,null);assert.equal(e.capitalKind,'none');assert.equal(e.status,'unknown');assert.notEqual(e.verification,'verified');
 }
 assert.equal(await event('本地公园举行周末节日庆典'),null);
});
