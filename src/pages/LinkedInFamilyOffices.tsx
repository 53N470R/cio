import {ArrowUpRight} from "lucide-react";
export function LinkedInFamilyOfficesPage(){
 return <div className="page dashboard-page"><div className="page-heading"><div><div className="eyebrow">FAMILY OFFICE RESEARCH</div><h1>LinkedIn · Family Offices</h1><p>Original family-office posts, with direct links back to their authors.</p></div></div>
 <section className="panel" style={{padding:28,maxWidth:850}} aria-labelledby="linkedin-connection-title">
  <div className="eyebrow">LINKEDIN CONNECTION</div>
  <h2 id="linkedin-connection-title">Awaiting an approved feed</h2>
  <p style={{color:"var(--muted)",lineHeight:1.8}}>Automatic LinkedIn retrieval is not connected yet. Once an approved feed is available, posts will show their author, publication date and a link that opens the original LinkedIn post.</p>
  <p style={{color:"var(--muted)",lineHeight:1.8}}>This section is separate from publisher news. No LinkedIn posts are counted as retrieved or verified while the connection is unavailable.</p>
  <details style={{marginTop:20,lineHeight:1.8}}><summary>What access is needed?</summary><p>An approved LinkedIn application with post-reading access for the relevant authors or company pages, or a licensed feed that permits displaying their posts. A personal LinkedIn login alone does not enable a public-post search feed.</p><a href="https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api" target="_blank" rel="noreferrer">LinkedIn’s official post access documentation <ArrowUpRight size={12} /></a></details>
 </section></div>;
}
