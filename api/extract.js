// /api/extract.js — Vercel Serverless Function
// Extrai todos os vídeos de uma playlist do YouTube usando a YouTube Data API v3

import https from 'https';

const API_BASE = 'https://www.googleapis.com/youtube/v3';

function fetchJSON(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (parsed.error) {
            reject(new Error(parsed.error.message || 'Erro na API do YouTube'));
          } else {
            resolve(parsed);
          }
        } catch (e) {
          reject(new Error('Resposta inválida da API'));
        }
      });
      res.on('error', reject);
    }).on('error', reject);
  });
}

function buildURL(endpoint, params) {
  const url = new URL(`${API_BASE}/${endpoint}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  return url.toString();
}

function extractPlaylistId(input) {
  let id = input.trim();
  try {
    const url = new URL(id);
    if (url.searchParams.has('list')) {
      return url.searchParams.get('list');
    }
  } catch (e) {
    // If it's not a valid URL, assume it's the raw ID
  }
  return id;
}

async function getPlaylistInfo(playlistId, apiKey) {
  const url = buildURL('playlists', { part: 'snippet', id: playlistId, key: apiKey });
  const data = await fetchJSON(url);
  if (data.items && data.items.length > 0) {
    return data.items[0].snippet.title;
  }
  throw new Error('Playlist não encontrada. Verifique se ela existe e é pública.');
}

async function fetchAllPlaylistItems(playlistId, apiKey) {
  const items = [];
  let pageToken = '';

  do {
    const params = {
      part: 'snippet',
      playlistId: playlistId,
      maxResults: '50',
      key: apiKey
    };
    if (pageToken) params.pageToken = pageToken;

    const url = buildURL('playlistItems', params);
    const data = await fetchJSON(url);

    if (data.items) {
      data.items.forEach(item => {
        if (item.snippet && item.snippet.resourceId && item.snippet.resourceId.videoId) {
          items.push({
            id: item.snippet.resourceId.videoId,
            title: item.snippet.title,
            publishedAt: item.snippet.publishedAt
          });
        }
      });
    }

    pageToken = data.nextPageToken || '';
  } while (pageToken);

  return items;
}

async function fetchVideoDetails(videoItems, apiKey) {
  const results = [];
  const batchSize = 50;

  for (let i = 0; i < videoItems.length; i += batchSize) {
    const batch = videoItems.slice(i, i + batchSize);
    const ids = batch.map(v => v.id).join(',');

    const url = buildURL('videos', { part: 'contentDetails', id: ids, key: apiKey });
    const data = await fetchJSON(url);

    const detailsMap = {};
    if (data.items) {
      data.items.forEach(item => {
        detailsMap[item.id] = item.contentDetails;
      });
    }

    batch.forEach(video => {
      const details = detailsMap[video.id];
      const durationISO = details?.duration || 'PT0S';
      const durationSeconds = parseISO8601(durationISO);

      results.push({
        id: video.id,
        title: video.title,
        url: `https://www.youtube.com/watch?v=${video.id}`,
        publishedAt: video.publishedAt,
        durationSeconds: durationSeconds,
        duration: formatDuration(durationSeconds)
      });
    });
  }

  return results;
}

function parseISO8601(iso) {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  return (parseInt(match[1] || 0) * 3600) + (parseInt(match[2] || 0) * 60) + parseInt(match[3] || 0);
}

function formatDuration(totalSeconds) {
  if (!totalSeconds || totalSeconds <= 0) return '0:00';
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'API key do YouTube não configurada no servidor.' });
  }

  const playlistParam = req.query.playlist;
  if (!playlistParam) {
    return res.status(400).json({ error: 'Parâmetro "playlist" é obrigatório.' });
  }

  try {
    const playlistId = extractPlaylistId(playlistParam);
    const playlistName = await getPlaylistInfo(playlistId, apiKey);
    const items = await fetchAllPlaylistItems(playlistId, apiKey);

    if (items.length === 0) {
      return res.status(200).json({
        playlist: playlistName,
        totalVideos: 0,
        videos: []
      });
    }

    const videos = await fetchVideoDetails(items, apiKey);

    return res.status(200).json({
      playlist: playlistName,
      playlistId: playlistId,
      totalVideos: videos.length,
      videos: videos
    });

  } catch (err) {
    return res.status(500).json({ error: err.message || 'Erro interno do servidor.' });
  }
}
