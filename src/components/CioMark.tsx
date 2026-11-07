import {useEffect,useRef} from 'react';
export function CioMark(){
 const host=useRef<HTMLSpanElement>(null);
 useEffect(()=>{
  let stopped=false,cleanup:(()=>void)|undefined;
  const element=host.current;if(!element)return;
  const observer=new IntersectionObserver(entries=>{if(!entries.some(entry=>entry.isIntersecting))return;observer.disconnect();
   void import('./atlasLogoScene.js').then(({mountAtlasLogo})=>{if(!stopped)cleanup=mountAtlasLogo(element);}).catch(()=>{element.dataset.atlasReady='false';});
  });observer.observe(element);
  return()=>{stopped=true;observer.disconnect();cleanup?.();};
 },[]);
 return <span ref={host} className="atlas-live-mark" aria-hidden="true"><img src="/icon.svg?v=orbital-1" alt="" draggable="false" /></span>;
}
