importScripts("core.js");

const Core = NetflixRatingsCore;
const DEFAULT_SETTINGS = {
  omdbApiKey: "",
  allocineEnabled: true,
  showUnavailable: false,
  cacheDays: 7
};
const CACHE_STORAGE_KEY = "ratingsCacheV2";
const NETFLIX_OVERRIDES = {
  // “Cash Queens” est le titre international de la série française “Les Lionnes”.
  "81683591": {
    omdbId: "tt34139155",
    allocinePath: "/series/ficheserie_gen_cserie=1000000156.html",
    allocineTitle: "Les Lionnes"
  }
};
const inFlight = new Map();
let cachePromise;

chrome.runtime.onInstalled.addListener(async () => {
  const current = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  await chrome.storage.sync.set(current);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "GET_RATINGS") {
    getRatings(String(message.title || "").trim(), String(message.netflixId || "").trim())
      .then((ratings) => sendResponse({ ok: true, ratings }))
      .catch((error) => sendResponse({ ok: false, error: error.message || "Erreur inconnue" }));
    return true;
  }
  if (message?.type === "CLEAR_RATINGS_CACHE") {
    clearCache()
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  return false;
});

async function loadCache() {
  if (!cachePromise) {
    cachePromise = chrome.storage.local
      .get(CACHE_STORAGE_KEY)
      .then((data) => data[CACHE_STORAGE_KEY] || {});
  }
  return cachePromise;
}

async function clearCache() {
  inFlight.clear();
  cachePromise = Promise.resolve({});
  await chrome.storage.local.remove(CACHE_STORAGE_KEY);
}

async function saveCache(cache) {
  await chrome.storage.local.set({ [CACHE_STORAGE_KEY]: cache });
}

async function getRatings(title, netflixId) {
  if (!title) throw new Error("Titre Netflix manquant");
  const key = `${netflixId || "title"}:${Core.normalizeTitle(title)}`;
  if (inFlight.has(key)) return inFlight.get(key);

  const task = getRatingsUnshared(title, netflixId, key).finally(() => inFlight.delete(key));
  inFlight.set(key, task);
  return task;
}

async function getRatingsUnshared(title, netflixId, cacheKey) {
  const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  const cache = await loadCache();
  const cached = cache[cacheKey];
  const maxAge = Math.max(1, Number(settings.cacheDays) || 7) * 86400000;

  if (cached && Date.now() - cached.savedAt < maxAge) {
    return { ...cached.value, fromCache: true, showUnavailable: settings.showUnavailable };
  }

  const omdbKey = String(settings.omdbApiKey || "").trim();
  const override = NETFLIX_OVERRIDES[netflixId] || null;
  const omdbPromise = omdbKey ? fetchOmdb(title, omdbKey, override) : Promise.resolve(Core.parseOmdb(null));
  const allocinePromise = settings.allocineEnabled
    ? fetchAllocine(title, override).catch(() => ({ rating: null, url: null, matchedTitle: null }))
    : Promise.resolve({ rating: null, url: null, matchedTitle: null });

  const [omdb, allocine] = await Promise.all([omdbPromise, allocinePromise]);
  const value = {
    title,
    imdb: omdb.imdb,
    allocine: allocine.rating,
    imdbId: omdb.imdbId,
    omdbMatchedTitle: omdb.matchedTitle,
    allocineMatchedTitle: allocine.matchedTitle,
    allocineUrl: allocine.url,
    omdbKeyMissing: !omdbKey,
    showUnavailable: settings.showUnavailable,
    fromCache: false
  };

  cache[cacheKey] = { savedAt: Date.now(), value };
  await saveCache(cache);
  return value;
}

async function fetchOmdb(title, apiKey, override) {
  let data = await requestOmdb(apiKey, override?.omdbId ? "i" : "t", override?.omdbId || title);
  if (data.Response === "False" && !override?.omdbId && !/API key/i.test(data.Error || "")) {
    const imdbId = await findImdbId(title);
    if (imdbId) data = await requestOmdb(apiKey, "i", imdbId);
  }
  if (data.Response === "False" && /API key/i.test(data.Error || "")) {
    throw new Error(`OMDb : ${data.Error}`);
  }
  return Core.parseOmdb(data);
}

async function requestOmdb(apiKey, parameter, value) {
  const url = new URL("https://www.omdbapi.com/");
  url.searchParams.set("apikey", apiKey);
  url.searchParams.set(parameter, value);
  url.searchParams.set("plot", "short");
  url.searchParams.set("r", "json");
  const response = await fetch(url, { credentials: "omit" });
  if (!response.ok) throw new Error(`OMDb HTTP ${response.status}`);
  return response.json();
}

async function findImdbId(title) {
  const slug = encodeURIComponent(title.toLocaleLowerCase("en").replace(/\s+/g, "_"));
  const response = await fetch(`https://v2.sg.media-imdb.com/suggestion/x/${slug}.json`, {
    credentials: "omit"
  });
  if (!response.ok) return null;
  const data = await response.json();
  const candidates = (Array.isArray(data.d) ? data.d : [])
    .filter((item) => /^tt\d+$/.test(item.id || "") && item.l)
    .map((item) => ({ ...item, score: Core.similarity(item.l, title) }))
    .sort((a, b) => b.score - a.score);
  return candidates[0] && candidates[0].score >= 0.78 ? candidates[0].id : null;
}

async function fetchAllocine(title, override) {
  if (override?.allocinePath) {
    const detailUrl = new URL(override.allocinePath, "https://www.allocine.fr").href;
    const detailResponse = await fetch(detailUrl, {
      credentials: "omit",
      headers: { "Accept-Language": "fr-FR,fr;q=0.9" }
    });
    if (!detailResponse.ok) throw new Error(`AlloCiné fiche HTTP ${detailResponse.status}`);
    return {
      rating: Core.parseAllocineRating(await detailResponse.text()),
      url: detailUrl,
      matchedTitle: override.allocineTitle || title
    };
  }

  const searchUrl = new URL("https://www.allocine.fr/rechercher/");
  searchUrl.searchParams.set("q", title);
  const searchResponse = await fetch(searchUrl, {
    credentials: "omit",
    headers: { "Accept-Language": "fr-FR,fr;q=0.9" }
  });
  if (!searchResponse.ok) throw new Error(`AlloCiné recherche HTTP ${searchResponse.status}`);
  const searchHtml = await searchResponse.text();
  const result = Core.chooseAllocineResult(Core.parseAllocineSearch(searchHtml), title);
  if (!result) return { rating: null, url: null, matchedTitle: null };

  const detailUrl = new URL(result.path, "https://www.allocine.fr").href;
  const detailResponse = await fetch(detailUrl, {
    credentials: "omit",
    headers: { "Accept-Language": "fr-FR,fr;q=0.9" }
  });
  if (!detailResponse.ok) throw new Error(`AlloCiné fiche HTTP ${detailResponse.status}`);
  const detailHtml = await detailResponse.text();
  return {
    rating: Core.parseAllocineRating(detailHtml),
    url: detailUrl,
    matchedTitle: result.title
  };
}
