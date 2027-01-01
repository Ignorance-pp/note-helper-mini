// utils/shareStats.js
const STATS_KEY = 'shareStatsMap';
const COMMENT_KEY = 'shareCommentsMap';

function safeGet(key) {
  try {
    const v = wx.getStorageSync(key);
    return v && typeof v === 'object' ? v : {};
  } catch (e) {
    return {};
  }
}

function safeSet(key, val) {
  try {
    wx.setStorageSync(key, val);
  } catch (e) {}
}

function getKey(item) {
  if (!item) return '';
  if (item.shareId !== undefined && item.shareId !== null && item.shareId !== '') {
    return 'sid_' + item.shareId;
  }
  if (item.shareCode) return 'code_' + item.shareCode;
  if (item.id !== undefined && item.id !== null && item.id !== '') {
    return 'id_' + item.id;
  }
  return '';
}

function getStatsMap() {
  return safeGet(STATS_KEY);
}

function getCommentsMap() {
  return safeGet(COMMENT_KEY);
}

function getStat(item) {
  const map = getStatsMap();
  const key = getKey(item);
  if (key && map[key] !== undefined) return map[key];

  const rawKeys = [item.shareId, item.shareCode, item.id].filter(Boolean);
  for (let i = 0; i < rawKeys.length; i++) {
    if (map[rawKeys[i]] !== undefined) return map[rawKeys[i]];
  }
  return {};
}

function getComments(item) {
  const map = getCommentsMap();
  const key = getKey(item);
  if (key && map[key] !== undefined) return map[key];

  const rawKeys = [item.shareId, item.shareCode, item.id].filter(Boolean);
  for (let i = 0; i < rawKeys.length; i++) {
    if (map[rawKeys[i]] !== undefined) return map[rawKeys[i]];
  }
  return [];
}

function updateStat(item, patch) {
  const key = getKey(item);
  if (!key) return;
  const map = getStatsMap();
  const old = map[key] && typeof map[key] === 'object' ? map[key] : {};
  map[key] = { ...old, ...patch };
  safeSet(STATS_KEY, map);
}

function saveComments(item, list) {
  const key = getKey(item);
  if (!key) return;
  const map = getCommentsMap();
  map[key] = Array.isArray(list) ? list : [];
  safeSet(COMMENT_KEY, map);
}

// 关键：接口字段优先，本地只兜底
function mergeNoteStat(note) {
  const local = getStat(note);
  const localComments = getComments(note);

  const hasServerLiked = note.liked !== undefined || note.isLiked !== undefined;
  const hasServerFavorited = note.favorited !== undefined || note.isFavorited !== undefined;

  const liked = hasServerLiked
    ? (!!note.liked || !!note.isLiked)
    : (local.liked !== undefined ? !!local.liked : false);

  const favorited = hasServerFavorited
    ? (!!note.favorited || !!note.isFavorited)
    : (local.favorited !== undefined ? !!local.favorited : false);

  const likeCount = note.likeCount !== undefined && note.likeCount !== null
    ? Number(note.likeCount) || 0
    : (local.likeCount !== undefined ? Number(local.likeCount) || 0 : 0);

  const favoriteCount = note.favoriteCount !== undefined && note.favoriteCount !== null
    ? Number(note.favoriteCount) || 0
    : (local.favoriteCount !== undefined ? Number(local.favoriteCount) || 0 : 0);

  const commentCount = note.commentCount !== undefined && note.commentCount !== null
    ? Number(note.commentCount) || 0
    : (localComments.length > 0 ? localComments.length : 0);

  return {
    ...note,
    liked,
    favorited,
    likeCount,
    favoriteCount,
    commentCount
  };
}

function aggregate(list) {
  const seen = new Set();
  let totalLikes = 0;
  let totalFavorites = 0;
  let totalComments = 0;

  (list || []).forEach(item => {
    const key = getKey(item);
    if (!key || seen.has(key)) return;
    seen.add(key);

    const merged = mergeNoteStat(item);
    totalLikes += merged.likeCount;
    totalFavorites += merged.favoriteCount;
    totalComments += merged.commentCount;
  });

  return { totalLikes, totalFavorites, totalComments };
}

module.exports = {
  STATS_KEY,
  COMMENT_KEY,
  getKey,
  getStatsMap,
  getCommentsMap,
  getStat,
  getComments,
  updateStat,
  saveComments,
  mergeNoteStat,
  aggregate
};