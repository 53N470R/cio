// Historical evidence validates the preserved discovery archive, independently
// of the deliberately smaller production ingestion allowlist.
import { readFileSync } from 'node:fs';
import type { SourceDefinition } from '../../shared/types';
const root=new URL('../../worker/',import.meta.url);
const index=JSON.parse(readFileSync(new URL('source-catalogue-index.json',root),'utf8'));
export const ARCHIVE_SOURCES:SourceDefinition[]=index.files.flatMap((path:string)=>JSON.parse(readFileSync(new URL(path,root),'utf8')));
export const ARCHIVE_SOURCE_BY_ID=new Map(ARCHIVE_SOURCES.map(s=>[s.id,s]));
