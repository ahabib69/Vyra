const CACHE_TTL = 2 * 60 * 60 * 1000;
const cache = new Map();

function ago(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

async function searchRecent(key, { query, region, language, categoryId, days = 14 }) {
  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    maxResults: "12",
    q: query,
    order: "viewCount",
    safeSearch: "moderate",
    regionCode: region,
    publishedAfter: ago(days),
    key
  });
  if (language) params.set("relevanceLanguage", language);
  if (categoryId) params.set("videoCategoryId", categoryId);

  const response = await fetch("https://www.googleapis.com/youtube/v3/search?" + params.toString());
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error?.message || "YouTube recent search failed");
  return (data.items || []).map(item => {
    const id = item.id?.videoId;
    if (!id || !item.snippet) return null;
    return {
      id,
      title: item.snippet.title || "Untitled video",
      channel: item.snippet.channelTitle || "YouTube creator",
      description: item.snippet.description || "",
      publishedAt: item.snippet.publishedAt || null,
      thumbnail: item.snippet.thumbnails?.high?.url ||
        item.snippet.thumbnails?.medium?.url ||
        `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      viewCount: 0,
      likeCount: 0,
      duration: ""
    };
  }).filter(Boolean);
}

async function attachVideoStats(key, videos) {
  const ids = [...new Set(videos.map(video => video.id))].slice(0, 50);
  if (!ids.length) return videos;
  const params = new URLSearchParams({
    part: "snippet,contentDetails,statistics",
    id: ids.join(","),
    key
  });
  const response = await fetch("https://www.googleapis.com/youtube/v3/videos?" + params.toString());
  const data = await response.json();
  if (!response.ok) {
    console.warn("VYRA could not load view and duration metadata:", data?.error?.message || response.status);
    return videos;
  }
  const details = new Map((data.items || []).map(item => [item.id, item]));
  return videos.map(video => {
    const item = details.get(video.id);
    if (!item) return video;
    return {
      ...video,
      title: item.snippet?.title || video.title,
      channel: item.snippet?.channelTitle || video.channel,
      description: item.snippet?.description || video.description,
      publishedAt: item.snippet?.publishedAt || video.publishedAt,
      thumbnail: item.snippet?.thumbnails?.maxres?.url ||
        item.snippet?.thumbnails?.high?.url || video.thumbnail,
      viewCount: Number(item.statistics?.viewCount || 0),
      likeCount: Number(item.statistics?.likeCount || 0),
      duration: item.contentDetails?.duration || ""
    };
  });
}

function preferredChannels(videos, names) {
  const filtered = videos.filter(video => {
    const channel = String(video.channel || "").toLowerCase().trim();
    return names.some(name => channel === name || channel.startsWith(name + " ") || channel.endsWith(" " + name));
  });
  return filtered.length >= Math.min(3, videos.length) ? filtered : videos;
}

function tagged(videos, tags) {
  return videos.map(video => ({ ...video, discoveryTags: tags }));
}

function uniqueVideos(groups) {
  const map = new Map();
  for (const group of groups) {
    for (const video of group) {
      if (!video) continue;
      if (!map.has(video.id)) map.set(video.id, video);
      else {
        const current = map.get(video.id);
        current.discoveryTags = [...new Set([...(current.discoveryTags || []), ...(video.discoveryTags || [])])];
      }
    }
  }
  return [...map.values()];
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const cacheKey = "regional-discover-v2";
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL) {
    res.setHeader("Cache-Control", "public, s-maxage=7200, stale-while-revalidate=14400");
    return res.status(200).json(cached.data);
  }

  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    return res.status(200).json({
      bangladesh: [], world: [], entertainment: [], trending: [], pickedForYou: [],
      degraded: true,
      notice: "Live discovery is not configured yet. Add YOUTUBE_API_KEY in Vercel to show current regional trends."
    });
  }

  const safeSearch = async config => {
    try { return await searchRecent(key, config); }
    catch (error) {
      console.warn("VYRA recent topic search unavailable:", config.region, config.categoryId, error.message);
      return [];
    }
  };

  try {
    let [bdNewsRaw, worldNewsRaw, bdEntertainmentRaw, worldEntertainmentRaw] = await Promise.all([
      safeSearch({ query: "বাংলাদেশ খবর আজ সর্বশেষ খবর রাজনীতি অর্থনীতি", region: "BD", language: "bn", categoryId: "25", days: 14 }),
      safeSearch({ query: "world international news latest headlines", region: "US", language: "en", categoryId: "25", days: 14 }),
      safeSearch({ query: "বাংলাদেশ বিনোদন গান সিনেমা নাটক সেলিব্রিটি", region: "BD", language: "bn", categoryId: "24", days: 30 }),
      safeSearch({ query: "latest entertainment news movies music celebrity trailers", region: "US", language: "en", categoryId: "24", days: 30 })
    ]);

    bdNewsRaw = preferredChannels(bdNewsRaw, ["star news", "dbc news", "somoy tv", "banglavision news", "channel 24", "jamuna tv", "independent television", "ekattor tv", "prothom alo", "the daily star", "news24", "ntv", "rtv", "bbc news bangla", "bdnews24.com"]);
    worldNewsRaw = preferredChannels(worldNewsRaw, ["abc news", "nbc news", "bbc news", "cbs news", "cnn", "reuters", "associated press", "al jazeera", "dw news", "france 24", "sky news", "pbs newshour", "euronews", "banglavision news"]);
    bdEntertainmentRaw = preferredChannels(bdEntertainmentRaw, ["hi feel", "star news", "dbc news", "somoy tv", "banglavision", "channel 24", "jamuna tv", "prothom alo", "the daily star", "rtv", "ntv"]);
    worldEntertainmentRaw = preferredChannels(worldEntertainmentRaw, ["variety", "the hollywood reporter", "billboard", "people", "entertainment tonight", "access hollywood", "netflix", "t-series", "sony music", "zee music", "bollywood hungama", "film companion", "abc news", "bbc news"]);

    const rawAll = uniqueVideos([bdNewsRaw, worldNewsRaw, bdEntertainmentRaw, worldEntertainmentRaw]);
    const enriched = await attachVideoStats(key, rawAll);
    const byId = new Map(enriched.map(video => [video.id, video]));
    const hydrate = videos => videos.map(video => byId.get(video.id) || video);
    const bangladesh = tagged(hydrate(bdNewsRaw), ["Bangladesh", "News", "Current affairs"]);
    const world = tagged(hydrate(worldNewsRaw), ["International", "World", "News"]);
    const entertainment = uniqueVideos([
      tagged(hydrate(bdEntertainmentRaw), ["Bangladesh", "Entertainment", "Culture"]),
      tagged(hydrate(worldEntertainmentRaw), ["International", "Entertainment", "Movies", "Music"])
    ]);
    const trending = uniqueVideos([bangladesh.slice(0, 5), world.slice(0, 4), entertainment.slice(0, 6)]).slice(0, 18);
    const pickedForYou = uniqueVideos([bangladesh, world.slice(0, 8), entertainment]).slice(0, 30);
    const degraded = !bangladesh.length && !world.length && !entertainment.length;
    const data = {
      bangladesh, world, entertainment, trending, pickedForYou,
      generatedAt: new Date().toISOString(),
      sources: {
        bangladesh: "Recent YouTube videos · Bangladesh · News & Politics · last 14 days",
        world: "Recent YouTube videos · International headlines · last 14 days",
        entertainment: "Recent YouTube videos · Bangladesh and international entertainment · last 30 days"
      },
      degraded,
      notice: degraded ? "YouTube returned no recent videos for these topics. Check the YouTube API key, quota and regional availability." : ""
    };
    cache.set(cacheKey, { at: Date.now(), data });
    if (cache.size > 20) cache.delete(cache.keys().next().value);
    res.setHeader("Cache-Control", "public, s-maxage=1800, stale-while-revalidate=3600");
    return res.status(200).json(data);
  } catch (error) {
    return res.status(502).json({ error: error.message || "Could not load current regional trends." });
  }
}
