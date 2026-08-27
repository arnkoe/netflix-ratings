# Netflix Ratings

Extension Chrome/Brave Manifest V3 qui ajoute, sur les vignettes de l’accueil Netflix et des résultats de recherche :

- IMDb (sur 10)
- AlloCiné, note spectateurs (sur 5)

Chaque note apparaît seule dans une pastille ronde en haut à droite : jaune pour IMDb, bleue pour AlloCiné.
Un clic sur une pastille ouvre la fiche IMDb ou AlloCiné correspondante dans un nouvel onglet.
Les pastilles sont plates, sans ombre ni bordure. La page des paramètres utilise le rendu HTML natif du navigateur, sans feuille de style.
Le logo reprend les deux pastilles de l’extension : jaune pour IMDb et bleue pour AlloCiné.

## Installation

1. Décompressez le dossier si vous utilisez l’archive ZIP.
2. Ouvrez `chrome://extensions` (ou `brave://extensions`).
3. Activez **Mode développeur**.
4. Cliquez sur **Charger l’extension non empaquetée**.
5. Sélectionnez le dossier `netflix-ratings`.
6. Cliquez sur l’icône de l’extension, collez une clé OMDb, puis **Enregistrer**.
7. Rechargez Netflix.

Une clé gratuite OMDb (limite annoncée : 1 000 requêtes par jour) est disponible sur <https://www.omdbapi.com/apikey.aspx>.

## Fonctionnement

- Le titre est lu depuis le libellé accessible de chaque vignette Netflix ; aucune classe CSS obfusquée de Netflix n’est utilisée.
- Seules les vignettes proches de l’écran déclenchent une recherche.
- Une même œuvre n’est demandée qu’une fois et les résultats sont mis en cache (7 jours par défaut).
- IMDb provient de l’API OMDb.
- Lorsqu’OMDb ne reconnaît pas directement un titre récent, l’extension cherche son identifiant dans les suggestions IMDb puis interroge OMDb avec cet identifiant.
- AlloCiné est lu, si activé, à partir des pages publiques de recherche et de fiche. Si le titre affiché par Netflix n’est pas reconnu, l’extension retrouve automatiquement son libellé français dans Wikidata à partir de l’identifiant IMDb, puis relance la recherche.
- Aucune donnée n’est envoyée à un serveur appartenant à cette extension. La clé OMDb est stockée avec `chrome.storage.sync` ; les notes en cache utilisent `chrome.storage.local`.

## Limites connues

- OMDb peut renvoyer une œuvre homonyme lorsque Netflix ne fournit pas l’année dans la vignette.
- L’extension affiche la note spectateurs AlloCiné, pas la note presse.
- La résolution des titres internationaux dépend de la présence d’un identifiant IMDb et d’un libellé français dans Wikidata. Elle ne repose sur aucune correspondance propre à une œuvre.
- OMDb publie son contenu sous licence CC BY-NC 4.0 et n’est pas affilié à IMDb. Vérifiez les licences applicables avant tout usage commercial.

## Dépannage

- Si seules les notes AlloCiné apparaissent, vérifiez et enregistrez la clé OMDb.
- Si une vignette reste sans badge, activez « Afficher les notes indisponibles avec — ».
- Après avoir changé les réglages, rechargez l’onglet Netflix.

Sources techniques : [documentation OMDb](https://www.omdbapi.com/), [clé OMDb](https://www.omdbapi.com/apikey.aspx), [jeux de données IMDb non commerciaux](https://developer.imdb.com/non-commercial-datasets/), [service de requêtes Wikidata](https://query.wikidata.org/).
