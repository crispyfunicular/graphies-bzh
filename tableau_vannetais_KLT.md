# Correspondances linguistiques et orthographiques : Vannetais ↔ KLT / Peurunvan

Ce tableau synthétise les principales correspondances (graphémiques, phonologiques, morphologiques et lexicales) entre le **vannetais** (graphie dite *Dihunamb* / Mériadeg Herrieu) et le **KLT (1908)** (avec rappel des formes correspondantes en *peurunvan* 1941 pour faciliter le repérage).

| Niveau de variation | Phénomène linguistique | Vannetais (Herrieu / *Dihunamb*) | KLT (1908) *(Peurunvan 1941)* | Exemples | Contrainte de modélisation TAL |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Graphémique & Phonologique** | **Évolution de *-th-* ancien** | `h` (parfois muet ou aspiré) | `z` *(Peur. `zh`)* | *brehoneg* ↔ *brezoneg* *(brezhoneg)*<br>*rah* ↔ *raz* *(razh)* | Règle régulière, mais exige un lexique pour distinguer le `h` issu de *-th-* du `h` étymologique (*hent*). |
| **Graphémique & Morphologique** | **Finales du pluriel** | `-eu`, `-ieu` | `-ou`, `-iou` *(Peur. `-où`, `-ioù`)* | *diforhieu* ↔ *diforc'hiou* *(diforc'hioù)*<br>*poelladenneu* ↔ *poelladennou* *(poelladennoù)* | Règle de fin de mot très productive et régulière sur les substantifs. |
| **Graphémique** | **Fricative vélaire (`c'h`)** | `h` | `c'h` *(Peur. `c'h`)* | *e heller* ↔ *e c'heller*<br>*klah* ↔ *klask* *(métathèse)* | Correspondance systématique, à combiner avec un module de démutation initiale. |
| **Graphémique** | **Nasalisation finale** | `-n` (ou pas de marque) | Pas de marque *(Peur. `-ñ`)* | *rein* ↔ *rei* *(reiñ)*<br>*skriûer* ↔ *skriver* | Règle morphologique (notamment aux infinitifs) + lexique fermé. |
| **Graphémique** | **Diacritiques et semi-voyelles** | `é`, `ù`, `û`, `w` | `e`, `v`, `ou` | *eùé* ↔ *ivez*<br>*skwér* ↔ *skwer* *(skouer)*<br>*alhuéieu* ↔ *alc'hweziou* *(alc'hwezioù)* | Règles de réécriture contextuelles (`eù` ↔ `iv` / `ev`, `w` ↔ `ou`). |
| **Graphémique** | **Palatalisation (`lh`, `nh`)** | `lh`, `nh` | `l`, `n` (ou `gl`, `gn`) | *alhuéieu* ↔ *alc'hweziou* | Règle phonographémique spécifique au vannetais. |
| **Phonologique & Lexical** | **Réalisations vocaliques de mots-outils** | *get* / *gat* (« avec »)<br>*àr* (« sur »)<br>*aveid* (« pour »)<br>*èl-se* (« ainsi ») | *gant*<br>*war*<br>*evid* *(evit)*<br>*evel-ze* *(evel-se)* | *get labour* ↔ *gant labour*<br>*àr diforhieu* ↔ *war diforc'hiou* | **Lexique fermé des mots-outils** (indispensable, ne relève pas de règles régulières). |
| **Morphosyntaxique** | **Prépositions conjuguées** | `-é`, `-eh`, `-ou` | `-o` *(Peur. `-e` / `-o`)* | *anehé* ↔ *anezo* *(anezhe)*<br>*genin* ↔ *ganin* | Table morphologique des prépositions conjuguées (*gant/get*, *a*, *da*, *war/àr*). |
| **Morphosyntaxique** | **Désinences du conditionnel / futur** | `-he` | `-fe` | *e vehe* ↔ *e vefe* | Règle morphologique verbale régulière (`-he` ↔ `-fe`). |
| **Morphosyntaxique** | **Pronom objet complément** | Pronom proclitique *o* | Préposition conjuguée *anezo* | *d'o lenn* ↔ *da lenn anezo* | Différence de construction syntaxique nécessitant une règle de réordonnancement ou un alignement phrastique. |
| **Lexical** | **Géosynonymes et locutions** | *a-barh* (« dans »)<br>*dre skwér* (« par exemple »)<br>*mar* (« si » / « plusieurs »)<br>*blead* (« année ») | *e-barz* *(e-barzh)*<br>*da skwer* *(da skouer)*<br>*ma* / *meur a*<br>*bloavez* *(bloavezh)* | *a-barh an diforhieu* ↔ *e-barz an diforc'hiou* | **Dictionnaire bivariétal** (passerelles lexicales). |

## Note méthodologique pour l'implémentation TAL

Contrairement au passage **KLT ↔ *Peurunvan*** (qui relève à \~90 % de règles orthographiques sur une même base dialectale), le passage **Vannetais ↔ KLT** combine deux opérations distinctes qu'il faut séparer dans l'architecture du code :

1. **Une couche de conversion graphémique et phonologique** (`rules_vannetais_klt.json`) qui traite les correspondances régulières (*-eu* ↔ *-ou*, *h* ↔ *z/c'h*, *-he* ↔ *-fe*, diacritiques).
2. **Une couche de correspondance lexicale et morphosyntaxique** (`lexicon_vannetais_klt.json`) qui gère les mots-outils (*get* ↔ *gant*, *àr* ↔ *war*, *a-barh* ↔ *e-barz*), les prépositions conjuguées (*anehé* ↔ *anezo*) et les géosynonymes (*blead* ↔ *bloavez*).