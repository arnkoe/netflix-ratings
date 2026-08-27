(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.NetflixRatingsCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function decodeHtml(value) {
    return String(value || "")
      .replace(/<[^>]*>/g, " ")
      .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
      .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
      .replace(/&amp;/gi, "&")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&nbsp;/gi, " ")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeTitle(value) {
    return decodeHtml(value)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("fr")
      .replace(/\([^)]*\)/g, " ")
      .replace(/\b(the|a|an|le|la|les|l|un|une|des)\b/g, " ")
      .replace(/[^a-z0-9]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i += 1) {
      const current = [i];
      for (let j = 1; j <= b.length; j += 1) {
        current[j] = Math.min(
          current[j - 1] + 1,
          previous[j] + 1,
          previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
        );
      }
      previous = current;
    }
    return previous[b.length];
  }

  function similarity(a, b) {
    const left = normalizeTitle(a);
    const right = normalizeTitle(b);
    if (!left || !right) return 0;
    if (left === right) return 1;
    const maxLength = Math.max(left.length, right.length);
    return 1 - levenshtein(left, right) / maxLength;
  }

  function chooseImdbSuggestion(results, requestedTitle) {
    if (!Array.isArray(results)) return null;
    const ranked = results
      .filter((item) => /^tt\d+$/.test(item?.id || "") && item.l)
      .map((item) => ({ ...item, score: similarity(item.l, requestedTitle) }))
      .sort((a, b) => b.score - a.score);
    return ranked[0] && ranked[0].score >= 0.78 ? ranked[0] : null;
  }

  function parseWikidataTitle(data) {
    const bindings = data?.results?.bindings;
    if (!Array.isArray(bindings)) return null;
    const value = bindings.find((item) => typeof item?.title?.value === "string")?.title?.value;
    return value?.trim() || null;
  }

  function decodeAllocinePath(className) {
    const token = String(className || "")
      .split(/\s+/)
      .find((part) => part.startsWith("ACr") && part.length > 12);
    if (!token) return null;
    try {
      const base64 = token.replace(/ACr/g, "");
      if (typeof atob === "function") return atob(base64);
      if (typeof Buffer !== "undefined") return Buffer.from(base64, "base64").toString("utf8");
    } catch (_) {
      return null;
    }
    return null;
  }

  function parseAllocineSearch(html) {
    const results = [];
    const pattern = /<h2\s+class=["']meta-title["']>[\s\S]*?<span\s+class=["']([^"']*meta-title-link[^"']*)["'][^>]*>([\s\S]*?)<\/span>/gi;
    let match;
    while ((match = pattern.exec(String(html || "")))) {
      const path = decodeAllocinePath(match[1]);
      const title = decodeHtml(match[2]);
      if (path && title && /^\/(film|series)\//.test(path)) {
        results.push({ title, path, type: path.startsWith("/series/") ? "series" : "movie" });
      }
    }
    return results;
  }

  function chooseAllocineResult(results, requestedTitle) {
    if (!Array.isArray(results) || !results.length) return null;
    const exact = results.find((item) => normalizeTitle(item.title) === normalizeTitle(requestedTitle));
    if (exact) return exact;
    // AlloCiné traduit souvent le titre recherché (par exemple “All Your Faces”
    // devient “Je verrai toujours vos visages”). Un résultat unique est alors
    // un signal plus fiable que la ressemblance textuelle.
    if (results.length === 1) return results[0];
    const ranked = results
      .map((item) => ({ ...item, score: similarity(item.title, requestedTitle) }))
      .sort((a, b) => b.score - a.score);
    return ranked[0] && ranked[0].score >= 0.74 ? ranked[0] : null;
  }

  function parseAllocineRating(html) {
    const source = String(html || "");
    const match = source.match(/rating-title[^>]*>\s*Spectateurs\s*<\/span>[\s\S]{0,1800}?stareval-note(?:\s+no-rating)?["'][^>]*>\s*([^<]+)\s*<\/span>/i);
    if (!match) return null;
    const value = decodeHtml(match[1]).replace(",", ".");
    return /^\d(?:\.\d)?$/.test(value) ? value : null;
  }

  function parseOmdb(data) {
    if (!data || data.Response === "False") {
      return { imdb: null, imdbId: null, matchedTitle: null, year: null };
    }
    return {
      imdb: data.imdbRating && data.imdbRating !== "N/A" ? data.imdbRating : null,
      imdbId: data.imdbID && data.imdbID !== "N/A" ? data.imdbID : null,
      matchedTitle: data.Title || null,
      year: data.Year || null
    };
  }

  return {
    chooseAllocineResult,
    chooseImdbSuggestion,
    decodeAllocinePath,
    decodeHtml,
    normalizeTitle,
    parseAllocineRating,
    parseAllocineSearch,
    parseOmdb,
    parseWikidataTitle,
    similarity
  };
});
