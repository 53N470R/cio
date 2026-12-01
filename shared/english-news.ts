import {francAll} from 'franc-min';
export function newsLanguage(item:{headline:string;summary?:string;originalLanguage?:string}):'en'|'other'|'unknown'{
 const text=(item.headline+' '+(item.summary??'')).replace(/&#(?:x[0-9a-f]+|\d+);/gi,' ').trim();
 const letters=text.match(/\p{L}/gu)??[];
 if(letters.length&&letters.filter(c=>/\p{Script=Latin}/u.test(c)).length/letters.length<0.9)return 'other';
 const hint=item.originalLanguage?.trim().toLowerCase().split(/[-_]/)[0];
 if(hint&&hint!=='und')return hint==='en'?'en':'other';
 const ranks=francAll(text,{minLength:20}),detected=ranks[0]?.[0];
 const englishScore=ranks.find(([language])=>language==='eng')?.[1]??0;
 const englishWords=new Set((text.toLowerCase().match(/\b(?:the|and|with|from|its|has|will|to|for|raises|announces|commits|acquires|secures|billion)\b/g)??[]));
 if(detected==='eng'||(englishScore>=0.9&&englishWords.size>=2))return 'en';
 return detected==='und'||englishScore>=0.9?'unknown':'other';
}
export const englishNews=(item:Parameters<typeof newsLanguage>[0])=>newsLanguage(item)==='en';
