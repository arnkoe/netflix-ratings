(function () {
  "use strict";

  const CARD_SELECTOR = 'a[aria-label][href*="jbv="]:has(img)';
  const registered = new WeakSet();
  const observed = new WeakSet();
  const ratingUrls = new WeakMap();
  let keyToastShown = false;
  let scanQueued = false;

  const intersection = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        intersection.unobserve(entry.target);
        loadRatings(entry.target);
      }
    },
    { rootMargin: "700px 500px", threshold: 0.01 }
  );

  function queueScan() {
    if (scanQueued) return;
    scanQueued = true;
    requestAnimationFrame(() => {
      scanQueued = false;
      scanCards();
    });
  }

  function scanCards() {
    document.querySelectorAll(CARD_SELECTOR).forEach((anchor) => {
      if (registered.has(anchor)) return;
      registered.add(anchor);
      anchor.classList.add("nr-card-anchor");
      createBadge(anchor);
      if (!observed.has(anchor)) {
        observed.add(anchor);
        intersection.observe(anchor);
      }
    });
  }

  function createBadge(anchor) {
    if (anchor.querySelector(":scope > .nr-ratings")) return;
    const badge = document.createElement("span");
    badge.className = "nr-ratings nr-loading";
    badge.setAttribute("aria-label", "Notes externes en cours de chargement");
    badge.innerHTML = [
      sourceMarkup("IMDb", "imdb"),
      sourceMarkup("AC", "ac")
    ].join("");
    badge.addEventListener("click", openRatingPage);
    badge.addEventListener("keydown", openRatingPage);
    anchor.appendChild(badge);
  }

  function sourceMarkup(label, source) {
    return `<span class="nr-source nr-${source}" aria-label="${label}"><em>…</em></span>`;
  }

  async function loadRatings(anchor) {
    if (!anchor.isConnected) return;
    const title = anchor.getAttribute("aria-label")?.trim();
    if (!title) return;
    const badge = anchor.querySelector(":scope > .nr-ratings");
    if (!badge || badge.dataset.loaded === "true") return;
    badge.dataset.loaded = "true";

    try {
      const url = new URL(anchor.href, location.origin);
      const netflixId = url.searchParams.get("jbv") || "";
      const response = await chrome.runtime.sendMessage({ type: "GET_RATINGS", title, netflixId });
      if (!response?.ok) throw new Error(response?.error || "Réponse indisponible");
      renderRatings(anchor, badge, response.ratings);
    } catch (error) {
      badge.remove();
    }
  }

  function renderRatings(anchor, badge, ratings) {
    const values = {
      imdb: ratings.imdb,
      ac: ratings.allocine
    };
    const destinations = {
      imdb: imdbUrl(ratings.imdbId),
      ac: externalUrl(ratings.allocineUrl, "https://www.allocine.fr")
    };
    const hasAny = Object.values(values).some(Boolean);
    if (!hasAny && !ratings.showUnavailable) {
      badge.remove();
      return;
    }

    badge.classList.remove("nr-loading", "nr-error");
    for (const [source, value] of Object.entries(values)) {
      const sourceNode = badge.querySelector(`.nr-${source}`);
      const node = sourceNode?.querySelector("em");
      if (node) node.textContent = value || "—";
      sourceNode?.classList.toggle("nr-unavailable", !value && !ratings.showUnavailable);
      configureSourceLink(sourceNode, destinations[source], source, value, titleFor(anchor));
    }

    const matches = [];
    if (ratings.omdbMatchedTitle && ratings.omdbMatchedTitle !== ratings.title) {
      matches.push(`OMDb : ${ratings.omdbMatchedTitle}`);
    }
    if (ratings.allocineMatchedTitle && ratings.allocineMatchedTitle !== ratings.title) {
      matches.push(`AlloCiné : ${ratings.allocineMatchedTitle}`);
    }
    badge.title = [
      `${titleFor(anchor)} — IMDb /10 · AlloCiné /5`,
      ...matches
    ].join("\n");
    badge.setAttribute("aria-label", badge.title.replace(/\n/g, ". "));

    if (ratings.omdbKeyMissing && !keyToastShown) showKeyToast();
  }

  function configureSourceLink(node, href, source, value, title) {
    if (!node || !href) return;
    const label = source === "imdb" ? "IMDb" : "AlloCiné";
    const scale = source === "imdb" ? "10" : "5";
    ratingUrls.set(node, href);
    node.classList.add("nr-clickable");
    node.setAttribute("role", "link");
    node.setAttribute("tabindex", "0");
    node.setAttribute(
      "aria-label",
      `Ouvrir la fiche ${label} de ${title}${value ? `, note ${value} sur ${scale}` : ""} dans un nouvel onglet`
    );
  }

  function imdbUrl(imdbId) {
    return /^tt\d+$/.test(String(imdbId || ""))
      ? `https://www.imdb.com/title/${imdbId}/`
      : null;
  }

  function externalUrl(value, expectedOrigin) {
    try {
      const url = new URL(value);
      return url.origin === expectedOrigin ? url.href : null;
    } catch (_) {
      return null;
    }
  }

  function openRatingPage(event) {
    if (event.type === "keydown" && event.key !== "Enter") return;
    const source = event.target.closest(".nr-source.nr-clickable");
    if (!source || !event.currentTarget.contains(source)) return;
    const href = ratingUrls.get(source);
    if (!href) return;
    event.preventDefault();
    event.stopPropagation();
    window.open(href, "_blank", "noopener,noreferrer");
  }

  function titleFor(anchor) {
    return anchor.getAttribute("aria-label") || "Titre Netflix";
  }

  function showKeyToast() {
    keyToastShown = true;
    const toast = document.createElement("div");
    toast.className = "nr-toast";
    toast.textContent = "Ratings : ajoutez une clé OMDb via l’icône de l’extension pour afficher IMDb.";
    document.body.appendChild(toast);
    setTimeout(() => toast.classList.add("nr-toast-visible"), 30);
    setTimeout(() => {
      toast.classList.remove("nr-toast-visible");
      setTimeout(() => toast.remove(), 350);
    }, 6500);
  }

  const observer = new MutationObserver(queueScan);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("popstate", queueScan);
  queueScan();
})();
