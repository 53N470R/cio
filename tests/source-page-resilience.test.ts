import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SourcesPage } from '../src/pages/Research';
import { sourceAvailability } from '../shared/source-availability';
import { SOURCES } from '../worker/providers';
import type { SourceHealth } from '../shared/types';

test('a failed source refresh retains the last successful directory and labels it as saved', async () => {
 const client=new QueryClient({defaultOptions:{queries:{retry:false,staleTime:Infinity,gcTime:Infinity}}});
 const source:SourceHealth={...SOURCES[0],name:'Saved publisher canary',lastModified:null,lastAttempt:'2026-11-01T00:00:00Z',lastSuccess:null,lastPublished:null,nextFetch:null,failures:1,lastError:'Publisher unavailable',itemCount:0,etag:null};
 const summaryKey=['source-summary'];
 const pageKey=['source-pages','all','test-revision',undefined];
 client.setQueryData(summaryKey,{...sourceAvailability([source]),revision:'test-revision'});
 client.setQueryData(pageKey,{items:[source],revision:'test-revision',nextCursor:null,total:1});
 client.setQueryData(['requested-source-status','test-revision'],[]);
 for(const queryKey of [summaryKey,pageKey]) await assert.rejects(client.fetchQuery({queryKey,staleTime:0,queryFn:async()=>{throw Error('Temporary database failure')}}));
 const html=renderToStaticMarkup(h(QueryClientProvider,{client},h(MemoryRouter,null,h(SourcesPage))));
 assert.match(html,/Saved publisher canary/);
 assert.match(html,/Showing saved source status/);
 assert.match(html,/<option value="all" selected="">All feeds/);
 client.clear();
});
