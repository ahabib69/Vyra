const REGIONS = new Set(["BD", "US", "IN"]);
const CACHE_TTL = 10 * 60 * 1000;
const cache = new Map();

function videoFrom(item) {
  const snippet = item.snippet || {};
  const id = typeof item.id === "string" ? item.id : item.id?.videoId;
  if (!id) return null;
  return {
    id,
    title: snippet.title || "Untitled video",
    channel: snippet.channelTitle || "YouTube creator",
    description: snippet.description || "",
    publishedAt: snippet.publishedAt || null,
    thumbnail: snippet.thumbnails?.maxres?.url ||
      snippet.thumbnails?.standard?.url ||
      snippet.thumbnails?.high?.url ||
      snippet.thumbnails?.medium?.url ||
      `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    viewCount: Number(item.statistics?.viewCount || 0),
    likeCount: Number(item.statistics?.likeCount || 0),
    duration: item.contentDetails?.duration || "",
    categoryId: snippet.categoryId || ""
  };
}

async function popularChart(key, region, categoryId) {
  const params = new URLSearchParams({
    part: "snippet,contentDetails,statistics",
    chart: "mostPopular",
    regionCode: region,
    videoCategoryId: categoryId,
    maxResults: "50",
    key
  });
  const response = await fetch("https://www.googleapis.com/youtube/v3/videos?" + params.toString());
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error?.message || `YouTube chart unavailable for ${region}/${categoryId}`);
  }
  const videos = (data.items || []).map(videoFrom).filter(Boolean);
  const fresh = videos.filter(video => {
    if (!video.publishedAt) return true;
    return Date.now() - Date.parse(video.publishedAt) <= 45 * 24 * 60 * 60 * 1000;
  });
  return fresh.length >= 6 ? fresh : videos;
}

function uniqueVideos(groups) {
  const seen = new Set();
  return groups.flat().filter(video => {
    if (!video || seen.has(video.id)) return false;
    seen.add(video.id);
    return true;
  });
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const requested = String(req.query.region || "BD").toUpperCase();
  const region = REGIONS.has(requested) ? requested : "BD";
  const cacheKey = "home:" + region;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL) {
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=1800");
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

  try {
    const safeChart = async (chartRegion, categoryId) => {
      try { return await popularChart(key, chartRegion, categoryId); }
      catch (error) { console.warn("VYRA chart unavailable:", chartRegion, categoryId, error.message); return []; }
    };
    const [bdNews, usNews, inNews, bdEntertainment, usEntertainment, bdMusic] = await Promise.all([
      safeChart("BD", "25"),
      safeChart("US", "25"),
      safeChart("IN", "25"),
      safeChart("BD", "24"),
      safeChart("US", "24"),
      safeChart("BD", "10")
    ]);

    const tagged = (videos, tags) => videos.map(video => ({ ...video, discoveryTags: tags }));
    const bdNewsTagged = tagged(bdNews, ["Bangladesh", "News", "Current affairs"]);
    const usNewsTagged = tagged(usNews, ["International", "World", "News"]);
    const inNewsTagged = tagged(inNews, ["International", "South Asia", "News"]);
    const bdEntertainmentTagged = tagged(bdEntertainment, ["Bangladesh", "Entertainment", "Culture"]);
    const usEntertainmentTagged = tagged(usEntertainment, ["International", "Entertainment", "Movies"]);
    const bdMusicTagged = tagged(bdMusic, ["Bangladesh", "Entertainment", "Music"]);
    const bangladesh = uniqueVideos([bdNewsTagged]).slice(0, 18);
    const world = uniqueVideos([usNewsTagged, inNewsTagged]).slice(0, 24);
    const entertainment = uniqueVideos([bdEntertainmentTagged, usEntertainmentTagged, bdMusicTagged]).slice(0, 24);
    const trending = uniqueVideos([bdNewsTagged.slice(0, 5), usNewsTagged.slice(0, 4), bdEntertainmentTagged.slice(0, 5), inNewsTagged.slice(0, 3)]).slice(0, 18);
    const pickedForYou = uniqueVideos([bdNewsTagged.slice(0, 7), bdEntertainmentTagged.slice(0, 6), usEntertainmentTagged.slice(0, 5), usNewsTagged.slice(0, 4), bdMusicTagged.slice(0, 4), inNewsTagged.slice(0, 4)]).slice(0, 30);
    const data = {
      bangladesh, world, entertainment, trending, pickedForYou,
      generatedAt: new Date().toISOString(), region,
      sources: { bangladesh: "YouTube Most Popular · Bangladesh · News & Politics", world: "YouTube Most Popular · US and India · News & Politics", entertainment: "YouTube Most Popular · Bangladesh and US · Entertainment and Music" },
      degraded: false
    };
    cache.set(cacheKey, { at: Date.now(), data });
    if (cache.size > 20) cache.delete(cache.keys().next().value);
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=1800");
    return res.status(200).json(data);
  } catch (error) {
    return res.status(502).json({ error: error.message || "Could not load current regional trends." });
  }
}
