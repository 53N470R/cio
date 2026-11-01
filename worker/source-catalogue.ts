import type {SourceDefinition} from "../shared/types";
import base from "./source-runtime/base.json";
import discoveries from "./source-runtime/discoveries.json";
import world0 from "./source-runtime/world-000.json";
import world1 from "./source-runtime/world-001.json";
const defaults={"reliability":"editorial","intervalSeconds":21600,"contentPolicy":"Publicly distributed feed headlines, dates and original links only. Investment observations only; no feed excerpts, full article bodies or images. Editorial reporting is not official confirmation; access and reuse permissions can change.","excerptMaxCharacters":0,"directHeadlineLink":true,"investmentOnly":true} as const;
type Row=[string,string,string,string,string,string,number];
const expand=(rows:unknown):SourceDefinition[]=>(rows as Row[]).map(r=>({id:r[0],publisherId:r[1],name:r[2],url:r[3],website:r[4],discoveryUrl:discoveries[r[6]],verifiedAt:r[5],...defaults} as SourceDefinition));
export default [...base,...expand(world0),...expand(world1)];
