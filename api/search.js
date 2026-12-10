/* YouTube discovery proxy with an official low-cost chart fallback when search.list is exhausted. */
const REGIONS=new Set(['BD','IN','US']);
const LANGUAGES=new Set(['bn','hi','en']);
const CATEGORIES=new Set(['For you','Music','Gaming','Movies','Live','Podcasts','Learning']);
const CATEGORY_IDS={Music:'10',Gaming:'20',Movies:'1',Live:'10'};
const SEARCH_CACHE_TTL=6*60*60*1000;
const POPULAR_CACHE_TTL=4*60*60*1000;
const cache=new Map();
const popularCache=new Map();
const inflight=new Map();
let searchQuotaBlockedUntil=0;

const CURATED=[
 ['jfKfPfyJRdk','lofi hip hop radio — beats to relax / study to','Lofi Girl','Music, chill, study, focus, live'],
 ['DWcJFNfaw9c','Interstellar — Main Theme','Hans Zimmer','Movies, soundtrack, cinematic, learning'],
 ['fLexgOxsZu0','The Weeknd — Blinding Lights','The Weeknd','Music, synthwave, pop'],
 ['hT_nvWreIhg','OneRepublic — Counting Stars','OneRepublic','Music, pop'],
 ['kJQP7kiw5Fk','Luis Fonsi — Despacito','Luis Fonsi','Music, latin, pop'],
 ['5qap5aO4i9A','lofi hip hop radio — chill beats','Lofi Girl','Music, chill, study, focus']
].map(([id,title,channel,description])=>({id,title,channel,description,thumbnail:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg'}));

const normalize=value=>String(value||'').replace(/\s+/g,' ').trim();
function responseHeaders(res,seconds=21600){
 res.setHeader('Cache-Control',`public, s-maxage=${seconds}, stale-while-revalidate=604800`);
 res.setHeader('Vary','Accept-Encoding');
}
function pacificParts(date){
 const values=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(date);
 return Object.fromEntries(values.filter(x=>x.type!=='literal').map(x=>[x.type,Number(x.value)]));
}
function nextPacificMidnight(){
 const now=pacificParts(new Date());
 const nextDay=new Date(Date.UTC(now.year,now.month-1,now.day+1));
 const year=nextDay.getUTCFullYear(),month=nextDay.getUTCMonth()+1,day=nextDay.getUTCDate();
 const guess=Date.UTC(year,month-1,day,0,0,0);
 const atGuess=pacificParts(new Date(guess));
 const localAsUtc=Date.UTC(atGuess.year,atGuess.month-1,atGuess.day,atGuess.hour,atGuess.minute,atGuess.second);
 return guess-(localAsUtc-guess)+60_000;
}
function isSearchQuotaError(status,data){
 const reasons=(data?.error?.errors||[]).map(item=>item.reason||'');
 const message=String(data?.error?.message||'').toLowerCase();
 return status===403&&(reasons.some(reason=>['quotaExceeded','dailyLimitExceeded','rateLimitExceeded','userRateLimitExceeded'].includes(reason))||message.includes('quota')||message.includes('search queries per day'));
}
function rankVideos(videos,query){
 const ignored=new Set(['the','and','for','with','from','that','this','want','show','give','videos','video','about','some','more','less','please','into','your','you']);
 const words=[...new Set(normalize(query).toLowerCase().match(/[a-z0-9-]{3,}/g)||[])].filter(word=>!ignored.has(word));
 return videos.map((video,index)=>{const content=(video.title+' '+(video.channel||'')+' '+(video.description||'')).toLowerCase();const score=words.reduce((total,word)=>total+(content.includes(word)?1:0),0);return{video,index,score}}).sort((a,b)=>b.score-a.score||a.index-b.index).map(entry=>entry.video);
}
function curatedResult(query,region,language,category){
 return{videos:rankVideos(CURATED,query),source:'curated-fallback',degraded:true,quotaExceeded:true,region,language,category,
  notice:'Live keyword search and the Popular chart are unavailable right now. VYRA is showing its built-in picks; your player, watchlist and history still work.'};
}
async function readPopular(key,region,language,category,query){
 const categoryId=CATEGORY_IDS[category]||'';
 const cacheKey=[region,language,categoryId||'all'].join('|');
 const existing=popularCache.get(cacheKey);
 if(existing&&Date.now()-existing.at<POPULAR_CACHE_TTL){
  return{videos:rankVideos(existing.videos,query),source:'popular-chart',degraded:true,quotaExceeded:true,region,language,category,
   notice:'VYRA has switched to YouTube’s official Most Popular chart because the daily keyword-search allowance is exhausted.'};
 }
 const fetchChart=async(videoCategoryId)=>{
  const params=new URLSearchParams({part:'snippet',chart:'mostPopular',regionCode:region,maxResults:'50',key});
  if(videoCategoryId)params.set('videoCategoryId',videoCategoryId);
  if(LANGUAGES.has(language))params.set('hl',language);
  const response=await fetch('https://www.googleapis.com/youtube/v3/videos?'+params.toString());
  const data=await response.json();
  if(!response.ok)throw new Error(data?.error?.message||'Popular chart unavailable');
  return(data.items||[]).filter(item=>item.id&&item.snippet).map(item=>({
   id:item.id,title:item.snippet.title||'Untitled',channel:item.snippet.channelTitle||'YouTube creator',
   description:item.snippet.description||'',publishedAt:item.snippet.publishedAt,
   thumbnail:item.snippet.thumbnails?.maxres?.url||item.snippet.thumbnails?.standard?.url||item.snippet.thumbnails?.high?.url||item.snippet.thumbnails?.medium?.url||('https://i.ytimg.com/vi/'+item.id+'/hqdefault.jpg')
  }));
 };
 let videos=await fetchChart(categoryId);
 if(!videos.length&&categoryId)videos=await fetchChart('');
 if(!videos.length)throw new Error('YouTube returned no Popular chart videos');
 popularCache.set(cacheKey,{at:Date.now(),videos});
 if(popularCache.size>30)popularCache.delete(popularCache.keys().next().value);
 return{videos:rankVideos(videos,query),source:'popular-chart',degraded:true,quotaExceeded:true,region,language,category,
  notice:'VYRA has switched to YouTube’s official Most Popular chart because the daily keyword-search allowance is exhausted.'};
}
async function popularOrCurated(key,region,language,category,query){
 if(key){try{return await readPopular(key,region,language,category,query)}catch{}}
 return curatedResult(query,region,language,category);
}

export default async function handler(req,res){
 if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
 const key=process.env.YOUTUBE_API_KEY;
 const q=normalize(req.query.q||'trending music videos').slice(0,500)||'trending videos';
 const requestedRegion=String(req.query.region||'BD').toUpperCase();
 const requestedLanguage=String(req.query.language||'mixed').toLowerCase();
 const requestedCategory=String(req.query.category||'For you');
 const region=REGIONS.has(requestedRegion)?requestedRegion:'BD';
 const language=LANGUAGES.has(requestedLanguage)?requestedLanguage:'mixed';
 const category=CATEGORIES.has(requestedCategory)?requestedCategory:'For you';
 const cacheKey=[q.toLowerCase(),region,language,category].join('|');
 const cached=cache.get(cacheKey);
 if(cached&&Date.now()-cached.at<SEARCH_CACHE_TTL){responseHeaders(res,cached.data.degraded?3600:21600);return res.status(200).json(cached.data)}

 /* The search.list bucket has a separate daily cap. Avoid repeatedly probing it after a quota response. */
 if(Date.now()<searchQuotaBlockedUntil){
  const result=await popularOrCurated(key,region,language,category,q);
  cache.set(cacheKey,{at:Date.now(),data:result});responseHeaders(res,3600);
  return res.status(200).json(result);
 }
 if(!key){
  const result=curatedResult(q,region,language,category);
  responseHeaders(res,3600);return res.status(200).json(result);
 }
 if(inflight.has(cacheKey)){
  try{const result=await inflight.get(cacheKey);responseHeaders(res,result.degraded?3600:21600);return res.status(200).json(result)}catch{}
 }
 const request=(async()=>{
  const params=new URLSearchParams({part:'snippet',type:'video',maxResults:'12',q,safeSearch:'moderate',key,regionCode:region,order:'relevance'});
  if(LANGUAGES.has(language))params.set('relevanceLanguage',language);
  const response=await fetch('https://www.googleapis.com/youtube/v3/search?'+params.toString());
  const data=await response.json();
  if(!response.ok){
   if(isSearchQuotaError(response.status,data)){
    searchQuotaBlockedUntil=nextPacificMidnight();
    return await popularOrCurated(key,region,language,category,q);
   }
   throw new Error(data?.error?.message||'YouTube search failed');
  }
  const videos=(data.items||[]).map(item=>({
   id:item.id?.videoId,title:item.snippet?.title||'Untitled',channel:item.snippet?.channelTitle||'YouTube creator',
   description:item.snippet?.description||'',publishedAt:item.snippet?.publishedAt,
   thumbnail:item.snippet?.thumbnails?.high?.url||item.snippet?.thumbnails?.medium?.url||''
  })).filter(video=>video.id);
  return{videos,source:'search',degraded:false,quotaExceeded:false,region,language,category};
 })();
 inflight.set(cacheKey,request);
 try{
  const result=await request;cache.set(cacheKey,{at:Date.now(),data:result});
  if(cache.size>250)cache.delete(cache.keys().next().value);
  responseHeaders(res,result.degraded?3600:21600);return res.status(200).json(result);
 }catch(error){
  responseHeaders(res,60);return res.status(502).json({error:error.message||'Could not reach YouTube. Check your connection and try again.',code:'YOUTUBE_ERROR'});
 }finally{inflight.delete(cacheKey)}
}
