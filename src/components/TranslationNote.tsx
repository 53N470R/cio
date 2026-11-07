import type {NewsTranslation} from "../../shared/translations";
export function TranslationNote({item}:{item:{headline:string;summary?:string;translation?:NewsTranslation}}){
 const t=item.translation;if(!t||t.originalLanguage==='en')return null;
 if(t.state==='restricted')return <span className="translation-note">Original text retained · publisher translation restrictions</span>;
 if(t.state!=='ready')return <span className="translation-note">English translation queued{t.languageName?` · Original: ${t.languageName}`:''}</span>;
 return <details className="translation-note"><summary>Machine translated · Originally in {t.languageName}</summary><div lang={t.originalLanguage} dir="auto"><p>{item.headline}</p>{item.summary&&<p>{item.summary}</p>}</div></details>;
}
