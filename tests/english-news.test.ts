import test from 'node:test';import assert from 'node:assert/strict';import {englishNews,newsLanguage} from '../shared/english-news';
test('only English original news is admitted',()=>{
 assert.equal(englishNews({headline:'Oman and Belarus discuss economic and investment cooperation'}),true);
 assert.equal(englishNews({headline:'中文投资新闻',originalLanguage:'en'}),false);
 assert.equal(englishNews({headline:'Investimento e noticias sobre o mercado financeiro',originalLanguage:'pt'}),false);
 assert.equal(englishNews({headline:'English translation of an article',originalLanguage:'ar'}),false);
 assert.equal(newsLanguage({headline:'ABC'}),'unknown');
 assert.equal(englishNews({headline:'Mubadala commits USD 2 billion to AI infrastructure'}),true);
 assert.equal(englishNews({headline:'Cyber Monday: 5 celulares intermediários que valem investimento'}),false);
});
