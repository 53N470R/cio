import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {AccountProvider} from '../src/accounts';
import {EventItem} from '../src/components/Common';
import {RelatedNews} from '../src/components/RelatedNews';
function render(child:React.ReactNode,path='/') {
 const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
 return renderToStaticMarkup(h(QueryClientProvider,{client},h(MemoryRouter,{initialEntries:[path]},h(AccountProvider,null,child))));
}
test('news headlines open discovery even for direct-link sources; publisher names retain original URLs',()=>{
 for(const directHeadlineLink of [true,false]) {
  const event={id:'fixture',headline:'Economic and investment cooperation',summary:'',domains:['gcc'],sourceName:'Publisher',url:'https://example.org/original',verification:'source_supported',status:'announced',amount:null,publishedAt:'2026-11-30',fetchedAt:'2026-11-30',directHeadlineLink} as any;
  const html=render(h(EventItem,{event}));
  assert.match(html,/class="event-headline" href="\/event\/fixture\?related=1#related-news"/);
  assert.match(html,/<a href="https:\/\/example.org\/original" target="_blank" rel="noreferrer">Publisher/);
 }
});
test('headline discovery starts without a second button click while ordinary report visits remain on-demand',()=>{
 const auto=render(h(RelatedNews,{eventId:'fixture'}),'/event/fixture?related=1#related-news');
 assert.doesNotMatch(auto,/<button>Discover related news<\/button>/);
 assert.match(auto,/id="related-news"/);
 const manual=render(h(RelatedNews,{eventId:'fixture'}),'/event/fixture');
 assert.match(manual,/<button>Discover related news<\/button>/);
});
