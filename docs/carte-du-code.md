# Carte du code : qui dessine, qui anime, qui a le droit de toucher à quoi

À lire **avant de créer quoi que ce soit** qui dessine, anime ou réagit au doigt (demande du propriétaire, 26/12/2026 : « il faut que tu vérifies déjà tout le code pour te dire : OK, ça je peux le faire, ça je peux pas le faire »). `node tests/proprete.mjs` refuse ce qui sort de cette carte.

## Une seule porte pour chaque chose

| Pour… | La seule porte | Où | Jamais |
|---|---|---|---|
| Mettre à jour un écran | `pose(el, html)` : ne touche qu'à ce qui a changé | `src/pose.js` | `el.innerHTML = …` dans un écran (tout est recréé, le téléphone l'affiche vide un instant) |
| Animer | `anim()`, `springAnim()` | `main.js` (`pickers.js` passe par la même) | `el.animate()` direct, une deuxième animation sur le même élément sans arrêter la première |
| Donner un calque | `calque(e)`, posé à l'arrivée de l'écran par `pret()` et gardé | `main.js`, `mouvement.js` | poser ou retirer `will-change` sur quelque chose qu'on voit |
| Faire partir un mouvement | `lot()` : tout ensemble, une fois tout dessiné | `main.js` | un départ à côté |
| Répondre au doigt | `vite(fn)` : tout de suite, petit élément qui a déjà son calque | `main.js` | attendre l'écran, ou faire bouger ainsi quelque chose de grand |
| Attendre quelque chose avant le départ | `retient()` ; bouton puis écran : `ensuite(fn)` | `main.js` | `setTimeout` |
| Faire quelque chose à l'instant du départ | `auDepart(fn)` | `main.js` | |
| Faire quelque chose une fois posé | `quandPose(fn)` | `mouvement.js` | `setTimeout` calé sur la durée |
| Jouer un clic pendant l'appui | `anticipe()` : seulement la barre du bas ; le vrai clic du même appui est refusé (`ANT.pris`) | `mouvement.js` | un autre `click()` pendant que le doigt est posé, un délai pour ignorer un clic |
| Ouvrir une fenêtre | `openLayer()` : elle ne répond à rien pendant `SOURD`, sauf sa croix | `main.js` | |
| Changer l'onglet de la barre du bas | `versOnglet(v)` | `main.js` | écrire `aria-current` ou `data-view` de la barre ailleurs |
| Afficher un montant | `eur()`, `eur0()`, `n0()`, `axLabel()` ; un libellé : `elib()` ; ce qu'on est en train de taper : `clair(fn)` | `main.js` | `EUR.format()` direct (l'œil ne le cacherait pas), `elib()` dans la valeur d'un champ (le texte masqué serait enregistré) |
| Lire un montant tapé | `parseAmount()` ; une phrase (« courses 45 ») : `phrase()` | `calcul.js` | `parseFloat`, `eval` |
| Arrondir au centime | `r2()` | `calcul.js` | un autre arrondi (sauf `importer.js`, qui reconnaît les lignes déjà importées) |
| Écrire une opération ou un fixe | avec `liens()` (à qui, payé par, abonnement), ensemble | `main.js` | l'opération d'abord, le reste après |
| Prévenir | `liste()` dans `rappels.js` | `rappels.js` | une notification créée ailleurs |
| Changer d'écran, de mois, de sous-page | `passage()` puis `arrive()` | `mouvement.js` | cacher ou montrer une `.view` à la main |

## Ce qui se passe quand on touche la barre du bas

1. **Appui** : `versOnglet()` sous `vite()` : la goutte part, l'onglet se colore.
2. **Image suivante** : le clic est joué d'avance (`anticipe()`), `lot()` s'ouvre et attend le doigt ; `setView()` écrit l'écran avec `pose()`, `pret()` donne les calques, `parBloc()` montre un bloc par image, à 1 % d'opacité.
3. **Lâcher** (le vrai clic du doigt est refusé : il tomberait sur ce qui vient d'arriver dessous), et tout est dessiné : l'ancien écran s'en va, le nouveau arrive, le titre change.
4. **Posé** : rien n'est retiré ni redessiné. L'ancien écran est rangé (`oublie()`), le bas du nouveau se dessine.

Dans une carte (choix, dépliant) : `prepare()` pose pendant l'appui une copie invisible de ce qu'on voit ; après le changement, `compare()` anime les différences, la copie s'efface.

## Ce qui surveille la page (n'en ajouter aucun sans raison écrite ici)

- `VIF.mo` (`mouvement.js`) : tout changement d'écran → `compare()`. Ignore ce qu'ajoutent les animations (classes `mv-…`, `seg-ind`).
- `segMO`, `segRO` (`main.js`) : fond des boutons à choix.
- `LG` (`main.js`) : éléments en verre qui arrivent. Ignore les animations.
- Tailles : barre du bas, graphique Année, colonnes de Mois sur PC, fenêtres (`cadre()`).
- Minuteries : pause des fonds animés ; sur PC seulement, un rendez-vous à minuit (`checkDay`, la date du jour change dans une fenêtre restée ouverte) ; rappels : programmés 1,5 s après le dernier changement (`planifie`, `rappels.js`), jamais à chaque affichage.

## Avant une nouveauté : les questions à se poser

1. Quelle porte du tableau l'accueille ? Si aucune, l'ajouter ici d'abord, et dire au propriétaire pourquoi.
2. Qui d'autre touche déjà cet élément (`grep` de son nom et de sa classe dans `src/`) ? Deux codes ne changent jamais la même chose.
3. Que coûte-t-elle à chaque geste (`tests/visuel/travail.mjs`, avant et après) ?
4. Que redessine-t-elle pendant qu'on la voit (`tests/visuel/redessins.mjs` : 0) ?
5. Que remplace-t-elle ? L'ancien code part dans le même travail.
