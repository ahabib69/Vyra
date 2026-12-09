export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=120, stale-while-revalidate=300');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return res.status(503).json({ error: 'YouTube API is not configured yet. Add YOUTUBE_API_KEY in Vercel environment variables.' });
  const q = String(req.query.q || 'music videos').slice(0, 100);
  const pageToken = String(req.query.pageToken || '').slice(0, 200);
  const category = String(req.query.category || '');
  const params = new URLSearchParams({ part: 'snippet', type: 'video', maxResults: '24', q, safeSearch: 'moderate', key });
  if (pageToken) params.set('pageToken', pageToken);
  if (category) params.set('videoCategoryId', category);
  try {
    const response = await fetch('https://www.googleapis.com/youtube/v3/search?' + params.toString());
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: data.error?.message || 'YouTube search failed' });
    const videos = (data.items || []).map(item => ({
      id: item.id?.videoId,
      title: item.snippet?.title || 'Untitled',
      channel: item.snippet?.channelTitle || 'YouTube creator',
      description: item.snippet?.description || '',
      publishedAt: item.snippet?.publishedAt,
      thumbnail: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url || '',
    })).filter(video => video.id);
    return res.status(200).json({ videos, nextPageToken: data.nextPageToken || null });
  } catch {
    return res.status(502).json({ error: 'Could not reach YouTube. Please try again.' });
  }
}