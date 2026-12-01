import {franc} from 'franc-min';
export function newsLanguage(item:{headline:string;summary?:string;originalLanguage?:string}):'en'|'other'|'unknown'{
 const text=(item.headline+' '+(item.summary??'')).replace(/&#(?:x[0-9a-f]+|\d+);/gi,' ').trim();
 const letters=text.match(/\p{L}/gu)??[];
 if(letters.length&&letters.filter(c=>/\p{Script=Latin}/u.test(c)).length/letters.length<0.9)return 'other';
 const hint=item.originalLanguage?.trim().toLowerCase().split(/[-_]/)[0];
 if(hint&&hint!=='und')return hint==='en'?'en':'other';
 const detected=franc(text,{minLength:20});return detected==='eng'?'en':detected==='und'?'unknown':'other';
}
export const englishNews=(item:Parameters<typeof newsLanguage>[0])=>newsLanguage(item)==='en';
