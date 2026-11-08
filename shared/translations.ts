export interface NewsTranslation {
  key?: string;
  state: 'pending' | 'ready' | 'restricted';
  originalLanguage?: string;
  languageName?: string;
  headline?: string;
  summary?: string;
}
export const displayHeadline=(item:{headline:string;translation?:NewsTranslation})=>item.translation?.state==='ready' ? item.translation.headline || item.headline : item.headline;
export const displaySummary=(item:{summary?:string;translation?:NewsTranslation})=>item.translation?.state==='ready' ? item.translation.summary ?? item.summary : item.summary;
