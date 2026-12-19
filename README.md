# graphies-bzh – conversion orthographique du breton

Conversion orthographique du breton par règles et lexique. Cette première version, de démonstration, convertit un texte entre la graphie **vannetaise** (Mériadeg Herrieu / *Dihunamb*) et le **KLT** (1908), dans les deux sens. Elle existe sous deux formes : une page web toute simple et un outil en ligne de commande. La méthode est symbolique, fondée sur des règles et un lexique explicites : elle n'est ni statistique ni neuronale.

Essayer en ligne : <https://crispyfunicular.github.io/graphies-bzh/>

```
Brehoneg a-barh an diforhieu   →   Brezoneg e-barz an diforc'hiou
get labour, d'o lenn           →   gant labour, da lenn anezo
```

## La page web

On tape ou on colle un texte, et la conversion s'affiche au fur et à mesure.

- Une phrase d'exemple, proposée en vannetais et en KLT, montre le fonctionnement en un clic. On la modifie dans `index.html` (boutons `exemple`).
- Le bouton ⇄ inverse le sens de conversion : le résultat devient le texte de départ.
- Le bouton **Copier** copie le résultat.
- Les mots modifiés sont surlignés. Un pointillé signale un mot qui a plusieurs équivalents possibles ; le survol les affiche.
- **Détail des modifications** indique, pour chaque mot, l'entrée du lexique ou la règle appliquée.
- Le lien **Comment ça marche ?** mène à une seconde page (`fonctionnement.html`) qui présente la méthode, les étapes, les règles, le lexique et les limites. Ses tableaux sont lus directement dans les fichiers JSON : ils restent à jour quand on enrichit les données.
- Le lien **État de l'art** mène à une troisième page (`etat-art.html`) : vingt-huit projets menés sur d'autres langues pour écrire, convertir et expliquer variantes graphiques et dialectales, avec ce que le breton peut en reprendre.

La page est statique (HTML, CSS, JavaScript) : il n'y a ni serveur d'application ni dépendance à installer.

**En local**, ouvrir directement `index.html` ne fonctionne pas : le navigateur bloque alors le chargement des fichiers JSON. Lancez un petit serveur dans le dossier du projet, puis ouvrez <http://localhost:8000> :

```bash
python3 -m http.server
```

**Sur GitHub Pages**, dans les réglages du dépôt : *Settings → Pages → Build and deployment*, choisissez la source *Deploy from a branch*, la branche principale et le dossier `/ (root)`. La page est alors publiée à l'adresse <https://crispyfunicular.github.io/graphies-bzh/>.

## La ligne de commande

Il suffit de Python 3, sans aucune dépendance : le script n'utilise que la bibliothèque standard (testé avec Python 3.12).

```bash
# vannetais → KLT (sens par défaut)
python3 correspondance.py "Brehoneg a-barh an diforhieu"

# KLT → vannetais
python3 correspondance.py "Brezoneg e-barz an diforc'hiou" --de klt

# convertir un fichier et écrire le résultat dans un autre
python3 correspondance.py -f texte.txt -o texte_klt.txt

# afficher, pour chaque mot modifié, l'entrée du lexique ou la règle appliquée
python3 correspondance.py "Brehoneg a-barh an diforhieu" --trace

# signaler les ambiguïtés sous la forme {forme1|forme2}
python3 correspondance.py "mar" --ambigus

# lister les règles d'un sens de conversion
python3 correspondance.py --regles --de klt
```

Exemple de trace :

```
$ python3 correspondance.py "Brehoneg a-barh an diforhieu" --trace
Brezoneg e-barz an diforc'hiou
Brehoneg → Brezoneg
    · radical : brehon- → brezon- : brehoneg → brezoneg
a-barh → e-barz
    · lexique : a-barh → e-barz
diforhieu → diforc'hiou
    · règle VK-rh (h après r → c'h) : diforhieu → diforc'hieu
    · règle VK-eu (pluriel -eu, -ieu → -ou, -iou) : diforc'hieu → diforc'hiou
```

## Fonctionnement

La méthode est **symbolique** : le convertisseur applique des règles explicites et un lexique, établis à partir du tableau de correspondances. Ce n'est ni un modèle statistique ni un réseau de neurones : rien n'est appris sur un corpus, aucune probabilité n'intervient. Un même texte donne donc toujours le même résultat, et chaque changement est justifié : c'est ce qu'affichent « Détail des modifications » sur la page et `--trace` en ligne de commande.

Le texte passe par les étapes suivantes, dans cet ordre :

1. **Normalisation** : les apostrophes et les traits d'union sont uniformisés, et les mots sont comparés en minuscules. Un mot est une suite de lettres : *c'h* y compte pour une seule lettre, et un composé à trait d'union reste un seul mot.
2. **Expressions** de plusieurs mots : *dre skwér* ↔ *da skwer*, *d'o lenn* ↔ *da lenn anezo*. C'est la seule étape qui peut changer l'ordre des mots. Un passage converti n'est plus retouché ensuite.
3. **Lexique** : un mot qui s'y trouve prend sa correspondance, et aucune règle ne s'applique ensuite (*get* → *gant*, *klah* → *klask*, *rah* → *raz*).
   - Les formes mutées sont reconnues : pour *hah*, le moteur cherche la forme non mutée *kah*, trouve *kaz*, puis réapplique la mutation, ce qui donne *c'haz*.
   - Quand plusieurs formes sont possibles, la première est retenue et les autres sont signalées : *mar* → *ma* (aussi possible : *meur a*).
   - Un composé absent du lexique en entier est cherché partie par partie.
4. **Radicaux** : *brehon-* → *brezon-* couvre *brehoneg* et ses dérivés. Les règles s'appliquent ensuite au reste du mot.
5. **Règles** : elles s'appliquent dans l'ordre du fichier, chacune au résultat de la précédente, sauf exceptions. Par exemple *diforhieu* → *diforc'hieu* (`VK-rh`) → *diforc'hiou* (`VK-eu`). Il y en a moins vers le vannetais, car aucune règle ne peut restituer les signes *é*, *û*, *ù*.
6. **Restitution** : les majuscules et les apostrophes typographiques (’) d'origine sont rétablies. La ponctuation n'est jamais modifiée.

La page [`fonctionnement.html`](fonctionnement.html) déroule ces étapes sur un exemple et affiche toutes les règles et tout le lexique. En ligne de commande, `python3 correspondance.py --regles` liste les règles.

**Deux moteurs, un seul jeu de données.** `correspondance.py` et `convertisseur.js` appliquent le même algorithme aux mêmes fichiers JSON et donnent les mêmes résultats. Une modification des données vaut pour les deux. Une modification de l'algorithme doit être reportée dans les deux fichiers.

## Contenu du dépôt

| Fichier | Rôle |
| :--- | :--- |
| [`index.html`](index.html) | La page web : le convertisseur |
| [`page.js`](page.js) | Interface du convertisseur : saisie, exemple, inversion, copie, détail des modifications |
| [`fonctionnement.html`](fonctionnement.html) | Page « Comment ça marche ? » : méthode, étapes, règles, lexique et limites |
| [`fonctionnement.js`](fonctionnement.js) | Remplit les tableaux de la page Fonctionnement à partir des fichiers JSON |
| [`etat-art.html`](etat-art.html) | Page « État de l'art » : projets menés sur d'autres langues et leur intérêt pour le breton |
| [`style.css`](style.css) | Mise en forme commune aux trois pages |
| [`convertisseur.js`](convertisseur.js) | Moteur de conversion de la page web, portage en JavaScript de `correspondance.py` |
| [`correspondance.py`](correspondance.py) | Moteur de conversion en Python et ligne de commande |
| [`rules_vannetais_klt.json`](rules_vannetais_klt.json) | Règles régulières : *-eu* ↔ *-ou*, *h* ↔ *c'h*, *-he* ↔ *-fe*, diacritiques… |
| [`lexicon_vannetais_klt.json`](lexicon_vannetais_klt.json) | Lexique : mots-outils, prépositions conjuguées, géosynonymes, radicaux, expressions |
| [`tests_vannetais_klt.json`](tests_vannetais_klt.json) | Cas de test communs aux deux moteurs |
| [`tests.js`](tests.js) | Lance ces cas de test sur le moteur de la page web |
| [`tableau_vannetais_KLT.md`](tableau_vannetais_KLT.md) | Tableau de référence des correspondances : graphie, phonologie, morphologie, lexique |

## Tests

```bash
python3 correspondance.py --tests   # moteur Python
node tests.js                       # moteur de la page web (nécessite Node.js)
```

Les deux commandes lisent les mêmes cas dans `tests_vannetais_klt.json`.

## Enrichir les données

La conversion est entièrement décrite par les deux fichiers JSON : on peut les enrichir sans toucher au code. Chaque fichier commence par un bloc `champs` qui documente ses champs.

**Ajouter un mot** dans la liste `mots` de `lexicon_vannetais_klt.json` :

```json
{"vannetais": "blead", "klt": "bloavez", "peurunvan": "bloavezh", "categorie": "géosynonyme", "source": "tableau"}
```

- `"sens": "vers_klt"` ou `"sens": "vers_vannetais"` limite l'entrée à un seul sens de conversion.
- Une liste (`"klt": ["ma", "meur a"]`) marque une ambiguïté : la première forme est retenue.
- `peurunvan` et `categorie` sont informatifs : ils ne servent pas à la conversion.

**Ajouter une règle** dans `vers_klt` ou `vers_vannetais` de `rules_vannetais_klt.json`. Le `motif` est une expression régulière en syntaxe Python, appliquée au mot en minuscules. L'ordre des règles compte : chaque règle s'applique au résultat de la précédente. La page web traduit les motifs en JavaScript : `\w`, `\d`, `\b`, les groupes nommés `(?P<nom>…)` et les références `\1` ou `\g<nom>` y fonctionnent comme en Python. Quelques constructions rares, comme les options en ligne `(?i)`, n'y sont pas prises en charge : `node tests.js` le signale.

**Champ `source`** : `tableau` signifie que la correspondance vient de [`tableau_vannetais_KLT.md`](tableau_vannetais_KLT.md). `ajout` signifie qu'elle a été ajoutée depuis et reste à valider.

Après chaque modification, lancez les deux commandes de test. Pour couvrir un nouveau cas, ajoutez une ligne à `tests_vannetais_klt.json`.

## Limites

- Le vocabulaire et la syntaxe restent ceux du texte d'origine : seuls les mots et les tournures inscrits au lexique sont remplacés par leur équivalent ; pour les autres, seule l'orthographe est adaptée.
- Aucune règle ne permet de distinguer le *h* vannetais issu d'un ancien *th* (*rah* → *raz*) du *h* qui note *c'h* : les mots en *h* < *th* doivent donc figurer au lexique. Sans son entrée, *rah* deviendrait *rac'h*.
- Il n'y a pas d'analyse de la phrase : chaque mot est traité isolément, sans tenir compte de son sens ni de sa fonction. Un mot à plusieurs sens reçoit une forme par défaut, et les autres sont seulement signalées.
- La tournure *d'o* + verbe ↔ *da* + verbe + *anezo* ne s'applique qu'aux verbes listés dans le lexique (pour l'instant : *lenn*), pour ne pas toucher *d'o zad* (« à leur père »).
- Du KLT vers le vannetais, les signes *é*, *û*, *ù* ne sont restitués que pour les mots du lexique.
- Les mots-outils absents du lexique ne sont pas convertis : l'article *er*, par exemple, reste *er*.
- Les entrées marquées `"source": "ajout"` restent à valider.

---

Réalisé par [Morgane Bona-Pellissier](https://bona-pellissier.net/).
