import test from "node:test";
import assert from "node:assert/strict";
import { parseFeed } from "../worker/intelligence";
const source={id:"sitemap-test",name:"Example Publisher",excerptMaxCharacters:0,directHeadlineLink:true};
const at="2026-10-26T06:00:00.000Z";
const xml=(body:string)=>`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${body}</urlset>`;
const entry=(date="2026-10-26T04:00:00Z",title="Example Capital invests USD 20 million in a factory")=>`<url><loc>https://example.org/deal?utm_source=sitemap</loc><news:news><news:publication><news:name>Example Publisher</news:name><news:language>en</news:language></news:publication><news:publication_date>${date}</news:publication_date><news:title>${title}</news:title></news:news></url>`;
test("publisher news sitemaps use explicit headlines and publication dates with canonical feed identity",async()=>{
 const [a]=await parseFeed(xml(entry()),source,at);
 assert.ok(a);assert.equal(a.headline,"Example Capital invests USD 20 million in a factory");
 assert.equal(a.url,"https://example.org/deal");assert.equal(a.publishedAt,"2026-10-26T04:00:00.000Z");assert.equal(a.summary,"");
 const [rss]=await parseFeed(`<rss><channel><item><title>${a.headline}</title><link>${a.url}</link><pubDate>Mon, 26 Oct 2026 04:00:00 GMT</pubDate></item></channel></rss>`,source,at);
 assert.equal(a.id,rss.id);assert.equal(a.directHeadlineLink,true);
});
test("generic URL sitemaps and invalid or undated news never invent articles",async()=>{
 await assert.rejects(()=>parseFeed('<urlset><url><loc>https://example.org/some-slug</loc><lastmod>2026-10-26</lastmod></url></urlset>',source,at));
 assert.equal((await parseFeed(xml(entry("invalid")),source,at)).length,0);
 assert.equal((await parseFeed(xml(entry("2030-01-01T00:00:00Z")),source,at)).length,0);
 assert.equal((await parseFeed(xml(entry("2026-10-26T04:00:00Z","")),source,at)).length,0);
 await assert.rejects(()=>parseFeed(xml(entry()).replace('http://www.google.com/schemas/sitemap-news/0.9','https://untrusted.example/ns'),source,at));
});
