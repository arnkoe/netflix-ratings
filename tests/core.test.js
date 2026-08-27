const assert = require("node:assert/strict");
const Core = require("../core.js");

assert.equal(Core.normalizeTitle("L’Été 36"), "ete 36");
assert.equal(Core.similarity("Breaking Bad", "Breaking Bad"), 1);
assert.equal(Core.chooseImdbSuggestion([
  { id: "nm0000001", l: "International Title" },
  { id: "tt1234567", l: "International Title" }
], "International Title").id, "tt1234567");
assert.equal(Core.chooseImdbSuggestion([
  { id: "tt0000001", l: "Un autre titre" }
], "International Title"), null);

const encodedSeries = "ACrL3NACrlcmllcy9maWNoZXNlcmllX2dlbl9jc2VyaWU9MzUxNy5odG1s";
assert.equal(
  Core.decodeAllocinePath(`${encodedSeries} meta-title-link`),
  "/series/ficheserie_gen_cserie=3517.html"
);

const searchFixture = `
  <h2 class="meta-title">
    <span class="${encodedSeries} meta-title-link">Breaking Bad</span>
  </h2>`;
const results = Core.parseAllocineSearch(searchFixture);
assert.deepEqual(results, [
  { title: "Breaking Bad", path: "/series/ficheserie_gen_cserie=3517.html", type: "series" }
]);
assert.equal(Core.chooseAllocineResult(results, "Breaking Bad").path, results[0].path);
assert.equal(Core.chooseAllocineResult(results, "All Your Faces").path, results[0].path);
assert.equal(Core.chooseAllocineResult([
  ...results,
  { title: "Autre œuvre", path: "/film/fichefilm_gen_cfilm=1.html", type: "movie" }
], "Aucun rapport"), null);

const detailFixture = `
  <span class="rating-title"> Spectateurs </span>
  <div class="stareval"><span class="stareval-note">4,7</span></div>`;
assert.equal(Core.parseAllocineRating(detailFixture), "4.7");

assert.deepEqual(Core.parseOmdb({
  Response: "True",
  Title: "Breaking Bad",
  Year: "2008–2013",
  imdbID: "tt0903747",
  imdbRating: "9.5",
  Ratings: [{ Source: "Internet Movie Database", Value: "9.5/10" }]
}), {
  imdb: "9.5",
  imdbId: "tt0903747",
  matchedTitle: "Breaking Bad",
  year: "2008–2013"
});

assert.equal(Core.parseWikidataTitle({
  results: {
    bindings: [{ title: { type: "literal", "xml:lang": "fr", value: "Titre français" } }]
  }
}), "Titre français");
assert.equal(Core.parseWikidataTitle({ results: { bindings: [] } }), null);

console.log("core.test.js: OK");
