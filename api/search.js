/* YouTube Data API proxy. Search requests cost quota, so normalize queries and cache aggressively. */
const REGIONS = new Set(['BD','IN','US']);
const LANGUAGES = new Set(['bn','hi','en']);
const CACHE_TTL = 30 * 60 * 1000;
const cache = new Map();
const inflight = new Map();
export default async function handler(req,res){
  res.setHeader('Cache-Control','s-maxage=1800, stale-while-revalidate=86400');
  res.setHeader('Vary','Accept-Encoding');
  if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
  const key=process.env.YOUTUBE_API_KEY;
  if(!key)return res.status(503).json({error:'YouTube API is not configured. Add YOUTUBE_API_KEY in Vercel environment variables.'});
  const q=String(req.query.q||'trending music videos').replace(/\\s+/g,' ').trim().slice(0,500);
  const region=String(req.query.region||'BD').toUpperCase();
  const language=String(req.query.language||'mixed').toLowerCase();
  const pageToken=String(req.query.pageToken||'').slice(0,200);
  const safeRegion=REGIONS.has(region)?region:'BD';
  const safeLanguage=LANGUAGES.has(language)?language:'mixed';
  const cacheKey=[q.toLowerCase(),safeRegion,safeLanguage,pageToken].join('|');
  const cached=cache.get(cacheKey);
  if(cached&&Date.now()-cached.at<CACHE_TTL)return res.status(200).json(cached.data);
  if(inflight.has(cacheKey)){
    try{return res.status(200).json(await inflight.get(cacheKey))}catch{}
  }
  const params=new URLSearchParams({part:'snippet',type:'video',maxResults:'12',q,safeSearch:'moderate',key,regionCode:safeRegion,order:'relevance'});
  if(LANGUAGES.has(safeLanguage))params.set('relevanceLanguage',safeLanguage);
  if(pageToken)params.set('pageToken',pageToken);
  const request=(async()=>{
    const response=await fetch('https://www.googleapis.com/youtube/v3/search?'+params.toString());
    const data=await response.json();
    if(!response.ok){
      const quota=data.error?.errors?.some(e=>e.reason==='quotaExceeded');
      const error=new Error(quota?'YouTube daily search quota is exhausted. Cached results will continue to work; new searches resume when the quota resets.':data.error?.message||'YouTube search failed');
      error.status=response.status;error.code=quota?'QUOTA_EXCEEDED':'YOUTUBE_ERROR';throw error;
    }
    const videos=(data.items||[]).map(item=>({id:item.id?.videoId,title:item.snippet?.title||'Untitled',channel:item.snippet?.channelTitle||'YouTube creator',description:item.snippet?.description||'',publishedAt:item.snippet?.publishedAt,thumbnail:item.snippet?.thumbnails?.high?.url||item.snippet?.thumbnails?.medium?.url||''})).filter(v=>v.id);
    const result={videos,nextPageToken:data.nextPageToken||null,region:safeRegion,language:safeLanguage};
    cache.set(cacheKey,{at:Date.now(),data:result});
    if(cache.size>250){const oldest=cache.keys().next().value;cache.delete(oldest)}
    return result;
  })();
  inflight.set(cacheKey,request);
  try{return res.status(200).json(await request)}
  catch(error){return res.status(error.status||502).json({error:error.message||'Could not reach YouTube. Check your connection and try again.',code:error.code||'NETWORK_ERROR'})}
  finally{inflight.delete(cacheKey)}
}