import {useQuery} from '@tanstack/react-query';
import {api} from './api';
import type {NewsTranslation} from '../shared/translations';

const waiting = new Map<string, {resolve:(value:NewsTranslation)=>void; reject:(error:unknown)=>void}[]>();
let timer: ReturnType<typeof setTimeout> | undefined;
// All visible cards share one bounded primary-key lookup, not repeated news or
// statistics queries. Translation polling never calls the AI service.
function lookup(key:string):Promise<NewsTranslation> {
  return new Promise((resolve,reject) => {
    waiting.set(key,[...(waiting.get(key)??[]),{resolve,reject}]);
    if(timer) return;
    timer=setTimeout(async()=>{
      timer=undefined;
      const entries=[...waiting]; waiting.clear();
      for(let offset=0;offset<entries.length;offset+=100){
        const chunk=entries.slice(offset,offset+100);
        try {
          const result=await api<Record<string,NewsTranslation>>(`/translations?ids=${chunk.map(([id])=>id).sort().join(',')}`);
          for(const [id,callbacks] of chunk)for(const callback of callbacks)callback.resolve(result[id]??{state:'pending',key:id});
        } catch(error){for(const [,callbacks] of chunk)for(const callback of callbacks)callback.reject(error);}
      }
    },0);
  });
}
export function useLiveTranslation<T extends {translation?:NewsTranslation}>(item:T):T {
  const key=item.translation?.key;
  const query=useQuery({
    queryKey:['translation',key], queryFn:()=>lookup(key!),
    enabled:!!key&&item.translation?.state==='pending',
    staleTime:60000,
    refetchInterval:query=>query.state.data?.state==='ready'?false:60000,
    refetchIntervalInBackground:false,
  });
  return query.data?.state==='ready'?{...item,translation:query.data}:item;
}
