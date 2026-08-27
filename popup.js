const DEFAULTS = {
  omdbApiKey: "",
  allocineEnabled: true,
  showUnavailable: false,
  cacheDays: 7
};

const elements = {
  key: document.querySelector("#omdb-key"),
  toggleKey: document.querySelector("#toggle-key"),
  allocine: document.querySelector("#allocine-enabled"),
  unavailable: document.querySelector("#show-unavailable"),
  cacheDays: document.querySelector("#cache-days"),
  save: document.querySelector("#save"),
  clear: document.querySelector("#clear-cache"),
  status: document.querySelector("#status")
};

init();

async function init() {
  const settings = await chrome.storage.sync.get(DEFAULTS);
  elements.key.value = settings.omdbApiKey || "";
  elements.allocine.checked = Boolean(settings.allocineEnabled);
  elements.unavailable.checked = Boolean(settings.showUnavailable);
  elements.cacheDays.value = String(settings.cacheDays || 7);
}

elements.toggleKey.addEventListener("click", () => {
  const reveal = elements.key.type === "password";
  elements.key.type = reveal ? "text" : "password";
  elements.toggleKey.textContent = reveal ? "Masquer" : "Voir";
});

elements.save.addEventListener("click", async () => {
  elements.save.disabled = true;
  try {
    await chrome.storage.sync.set({
      omdbApiKey: elements.key.value.trim(),
      allocineEnabled: elements.allocine.checked,
      showUnavailable: elements.unavailable.checked,
      cacheDays: Number(elements.cacheDays.value)
    });
    await chrome.runtime.sendMessage({ type: "CLEAR_RATINGS_CACHE" });
    setStatus("Enregistré. Rechargez Netflix.");
  } catch (error) {
    setStatus(error.message || "Impossible d’enregistrer les réglages.", true);
  } finally {
    elements.save.disabled = false;
  }
});

elements.clear.addEventListener("click", async () => {
  elements.clear.disabled = true;
  try {
    await chrome.runtime.sendMessage({ type: "CLEAR_RATINGS_CACHE" });
    setStatus("Cache vidé.");
  } catch (error) {
    setStatus(error.message || "Impossible de vider le cache.", true);
  } finally {
    elements.clear.disabled = false;
  }
});

function setStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle("error", isError);
}
