/* YouTube Data API proxy. The key stays server-side; Vercel caches identical queries. */
const REGIONS = new Set(['BD','IN','US']);
const LANGUAGES = new Set(['bn','hi','en']);
export default async function handler(req,res){
  res.setHeader('Cache-Control','s-maxage=180, stale-while-revalidate=600');
  res.setHeader('Vary','Accept-Encoding');
  if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
  const key=process.env.YOUTUBE_API_KEY;
  if(!key)return res.status(503).json({error:'YouTube API is not configured. Add YOUTUBE_API_KEY in Vercel environment variables.'});
  const q=String(req.query.q||'trending music videos').trim().slice(0,100);
  const region=String(req.query.region||'BD').toUpperCase();
  const language=String(req.query.language||'mixed').toLowerCase();
  const pageToken=String(req.query.pageToken||'').slice(0,200);
  const params=new URLSearchParams({part:'snippet',type:'video',maxResults:'24',q,safeSearch:'moderate',key,regionCode:REGIONS.has(region)?region:'BD',order:'relevance'});
  if(LANGUAGES.has(language))params.set('relevanceLanguage',language);
  if(pageToken)params.set('pageToken',pageToken);
  try{
    const response=await fetch('https://www.googleapis.com/youtube/v3/search?'+params.toString());
    const data=await response.json();
    if(!response.ok){
      const quota=data.error?.errors?.some(e=>e.reason==='quotaExceeded');
      return res.status(response.status).json({error:quota?'YouTube API quota exceeded. Try again later.':data.error?.message||'YouTube search failed',code:quota?'QUOTA_EXCEEDED':'YOUTUBE_ERROR'});
    }
    const videos=(data.items||[]).map(item=>({id:item.id?.videoId,title:item.snippet?.title||'Untitled',channel:item.snippet?.channelTitle||'YouTube creator',description:item.snippet?.description||'',publishedAt:item.snippet?.publishedAt,thumbnail:item.snippet?.thumbnails?.high?.url||item.snippet?.thumbnails?.medium?.url||''})).filter(v=>v.id);
    return res.status(200).json({videos,nextPageToken:data.nextPageToken||null,region:REGIONS.has(region)?region:'BD',language});
  }catch{return res.status(502).json({error:'Could not reach YouTube. Check your connection and try again.',code:'NETWORK_ERROR'});}
}