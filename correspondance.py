#!/usr/bin/env python3
"""
correspondance.py – conversion orthographique du breton

    vannetais (Herrieu / Dihunamb)  ↔  KLT (1908)

Données (tableau_vannetais_KLT.md) : deux fichiers JSON, à côté du script,
    rules_vannetais_klt.json    couche graphémique et phonologique (règles)
    lexicon_vannetais_klt.json  couche lexicale et morphosyntaxique (mots-outils,
                                prépositions conjuguées, géosynonymes, expressions)

Le texte est traité en deux couches :
  1. les expressions de plusieurs mots (dre skwér ↔ da skwer, d'o lenn ↔ da lenn anezo) ;
  2. mot par mot : lexique (formes mutées comprises : er hah → er c'haz),
     radicaux, puis règles dans l'ordre, sauf exceptions.

La page web utilise convertisseur.js, portage en JavaScript de ce moteur : toute
modification de l'algorithme doit être faite dans les deux fichiers. Les cas de
test (tests_vannetais_klt.json) sont communs aux deux.

Usage :
    python3 correspondance.py "Brehoneg a-barh an diforhieu"
    python3 correspondance.py "Brezoneg e-barz an diforc'hiou" --de klt
    python3 correspondance.py -f texte.txt --trace
    echo "get labour" | python3 correspondance.py
    python3 correspondance.py --regles --de klt
    python3 correspondance.py --tests
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

DOSSIER = Path(__file__).resolve().parent
FICHIER_REGLES = DOSSIER / "rules_vannetais_klt.json"
FICHIER_LEXIQUE = DOSSIER / "lexicon_vannetais_klt.json"
FICHIER_TESTS = DOSSIER / "tests_vannetais_klt.json"

GRAPHIES = {
    "vannetais": "vannetais (Herrieu / Dihunamb)",
    "klt": "KLT (1908)",
}

APOSTROPHES = "'’ʼ"


# ═════════════════════════════════════════════════════════════════════════════
# STRUCTURES
# ═════════════════════════════════════════════════════════════════════════════

@dataclass
class Regle:
    id: str
    nom: str
    motif: str            # expression régulière, appliquée au mot en minuscules
    remplacement: str
    portee: str = "segment"   # "segment" : chaque partie d'un composé ; "mot" : mot entier
    exceptions: frozenset = frozenset()  # formes d'entrée sur lesquelles la règle est bloquée

    def __post_init__(self):
        try:
            self.regex = re.compile(self.motif)
        except re.error as err:
            raise ValueError(f"Règle {self.id} : motif invalide /{self.motif}/ ({err})") from err
        self.exceptions = frozenset(e.lower() for e in self.exceptions)


@dataclass
class Expression:
    """Correspondance de plusieurs mots, avec éventuellement une case {verbe}."""
    source: str
    cible: str
    verbes: tuple = ()

    def __post_init__(self):
        motif = re.escape(self.source.lower()).replace(r"\ ", r"\s+")
        motif = motif.replace("'", f"[{APOSTROPHES}]")
        if "{verbe}" in self.source:
            if not self.verbes:
                raise ValueError(f"Expression « {self.source} » : liste « verbes » vide.")
            choix = "|".join(re.escape(v) for v in sorted(self.verbes, key=len, reverse=True))
            motif = motif.replace(re.escape("{verbe}"), f"(?P<verbe>{choix})")
        self.regex = re.compile(rf"(?<![^\W\d_]){motif}(?![^\W\d_])", re.IGNORECASE)

    def remplacer(self, m: re.Match, convertir_verbe, apos_texte: str | None = None) -> str:
        sortie = self.cible
        if "verbe" in m.groupdict():
            sortie = sortie.replace("{verbe}", convertir_verbe(m.group("verbe")))
        if m.group()[0].isupper():
            sortie = sortie[0].upper() + sortie[1:]
        apos = next((c for c in m.group() if c in APOSTROPHES[1:]), apos_texte)
        return sortie.replace("'", apos) if apos else sortie


# Mutations consonantiques initiales :
# (initiale mutée dans la source, initiale mutée dans la cible, initiale radicale, nom)
MUTATIONS_COMMUNES = [
    ("c'h", "c'h", "k", "spirantisation k → c'h"), ("c'h", "c'h", "g", "adoucissement g → c'h"),
    ("w", "w", "gw", "adoucissement gw → w"),
    ("z", "z", "d", "adoucissement d → z"), ("z", "z", "t", "spirantisation t → z"),
    ("v", "v", "b", "adoucissement b → v"), ("v", "v", "m", "adoucissement m → v"),
    ("f", "f", "p", "spirantisation p → f"),
    ("g", "g", "k", "adoucissement k → g"), ("b", "b", "p", "adoucissement p → b"),
    ("d", "d", "t", "adoucissement t → d"),
    ("p", "p", "b", "durcissement b → p"), ("t", "t", "d", "durcissement d → t"),
    ("k", "k", "g", "durcissement g → k"),
]


def mutations_avec(propres: list[tuple]) -> list[tuple]:
    """Mutations propres à une étape, puis mutations communes non redéfinies."""
    redefinies = {m[0] for m in propres}
    return propres + [m for m in MUTATIONS_COMMUNES if m[0] not in redefinies]


@dataclass
class Etape:
    lexique: dict[str, list[str]] = field(default_factory=dict)
    radicaux: dict[str, str] = field(default_factory=dict)
    exceptions_radicaux: frozenset = frozenset()
    regles: list[Regle] = field(default_factory=list)
    expressions: list[Expression] = field(default_factory=list)
    mutations: list[tuple] = field(default_factory=lambda: list(MUTATIONS_COMMUNES))


# ═════════════════════════════════════════════════════════════════════════════
# CHARGEMENT DES FICHIERS JSON
# ═════════════════════════════════════════════════════════════════════════════

def _liste(x) -> list:
    return x if isinstance(x, list) else [x]


def _lire_json(fichier: Path) -> dict:
    try:
        return json.loads(fichier.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise SystemExit(f"Fichier de données introuvable : {fichier}") from None
    except json.JSONDecodeError as err:
        raise SystemExit(f"{fichier.name} : JSON invalide ({err})") from None


def charger_etapes(fichier_regles: Path, fichier_lexique: Path) -> dict[tuple[str, str], Etape]:
    """Étapes vannetais → KLT et KLT → vannetais, à partir des règles et du lexique."""
    regles = _lire_json(fichier_regles)
    lexique = _lire_json(fichier_lexique)
    etapes: dict[tuple[str, str], Etape] = {}
    for src, cib in (("vannetais", "klt"), ("klt", "vannetais")):
        sens = f"vers_{cib}"

        def actif(entree: dict) -> bool:
            return entree.get("sens", "les_deux") in ("les_deux", sens)

        etape = Etape()
        for e in filter(actif, lexique.get("mots", [])):
            for forme in _liste(e[src]):
                cibles = etape.lexique.setdefault(forme.lower(), [])
                cibles += [c for c in _liste(e[cib]) if c not in cibles]
        for e in filter(actif, lexique.get("radicaux", [])):
            etape.radicaux.setdefault(e[src].lower(), _liste(e[cib])[0])
        etape.exceptions_radicaux = frozenset(lexique.get("exceptions_radicaux", {}).get(sens, []))
        for e in filter(actif, lexique.get("expressions", [])):
            etape.expressions.append(Expression(e[src], e[cib], tuple(e.get("verbes", ()))))
        try:
            etape.regles = [Regle(r["id"], r["nom"], r["motif"], r["remplacement"],
                                  r.get("portee", "segment"), r.get("exceptions", ()))
                            for r in regles.get(sens, [])]
        except ValueError as err:
            raise SystemExit(f"{fichier_regles.name} : {err}") from err
        etape.mutations = mutations_avec(
            [(m["initiale_source"], m["initiale_cible"], m["radicale"], m["nom"])
             for m in regles.get("mutations", {}).get(sens, [])])
        etapes[(src, cib)] = etape
    return etapes


ETAPES = charger_etapes(FICHIER_REGLES, FICHIER_LEXIQUE)


# ═════════════════════════════════════════════════════════════════════════════
# MOTEUR
# ═════════════════════════════════════════════════════════════════════════════

MOT = re.compile(rf"(?:[cC][{APOSTROPHES}][hH]|[^\W\d_])+"
                 rf"(?:[-‐‑](?:[cC][{APOSTROPHES}][hH]|[^\W\d_])+)*")


@dataclass
class Resultat:
    source: str
    forme: str
    alternatives: list[str] = field(default_factory=list)
    trace: list[str] = field(default_factory=list)


def normaliser(mot: str) -> str:
    mot = unicodedata.normalize("NFC", mot)
    for a in APOSTROPHES[1:]:
        mot = mot.replace(a, "'")
    return re.sub("[‐‑]", "-", mot).lower()


def demutations(forme: str, mutations: list[tuple]):
    """Radicaux possibles d'une forme mutée : (radical, initiale mutée cible, initiale radicale, nom)."""
    for mutee_src, mutee_cib, radicale, nom in mutations:
        if forme.startswith(mutee_src) and len(forme) > len(mutee_src):
            yield radicale + forme[len(mutee_src):], mutee_cib, radicale, nom


def chercher_lexique(forme: str, etape: Etape) -> tuple[list[str], str] | None:
    lexique = etape.lexique
    if forme in lexique:
        cibles = lexique[forme]
        return cibles, f"lexique : {forme} → {' | '.join(cibles)}"
    for radical, mutee, initiale, nom in demutations(forme, etape.mutations):
        if radical in lexique:
            cibles = [mutee + c[len(initiale):] for c in lexique[radical] if c.startswith(initiale)]
            if cibles:
                return cibles, (f"lexique, forme mutée ({nom}) : {forme} ← {radical} → "
                                f"{' | '.join(lexique[radical])}, mutation réappliquée → "
                                f"{' | '.join(cibles)}")
    return None


def chercher_radical(forme: str, etape: Etape) -> tuple[str, str] | None:
    candidats = [(forme, None, None, None), *demutations(forme, etape.mutations)]
    for radical_mot, mutee, initiale, nom in candidats:
        if radical_mot in etape.exceptions_radicaux:
            return None
        for rad in sorted(etape.radicaux, key=len, reverse=True):
            if radical_mot.startswith(rad):
                nouveau = etape.radicaux[rad] + radical_mot[len(rad):]
                if mutee is None:
                    return nouveau, f"radical : {rad}- → {etape.radicaux[rad]}- : {forme} → {nouveau}"
                if nouveau.startswith(initiale):
                    remute = mutee + nouveau[len(initiale):]
                    return remute, (f"radical, forme mutée ({nom}) : {rad}- → "
                                    f"{etape.radicaux[rad]}- : {forme} → {remute}")
    return None


def appliquer_regles(forme: str, origine: str, etape: Etape, portee: str, trace: list) -> str:
    bloquants = {origine} | {r for r, *_ in demutations(origine, etape.mutations)}
    for regle in etape.regles:
        if regle.portee != portee:
            continue
        nouveau = regle.regex.sub(regle.remplacement, forme)
        if nouveau == forme:
            continue
        if regle.exceptions & bloquants:
            trace.append(f"règle {regle.id} bloquée (exception : {origine})")
            continue
        trace.append(f"règle {regle.id} ({regle.nom}) : {forme} → {nouveau}")
        forme = nouveau
    return forme


def convertir_forme(forme: str, etape: Etape) -> tuple[str, list[str], list[str]]:
    """Convertit une forme normalisée (minuscules) : (forme, alternatives, trace)."""
    trace: list[str] = []
    trouve = chercher_lexique(forme, etape)
    if trouve:  # mot entier dans le lexique : aucune règle ne s'applique
        cibles, explication = trouve
        return cibles[0], cibles[1:], [explication]

    segments = forme.split("-")
    sortie, variantes = [], []
    for i, seg in enumerate(segments):
        trouve = chercher_lexique(seg, etape) if len(segments) > 1 else None
        if trouve:
            cibles, explication = trouve
            trace.append(explication)
            sortie.append(cibles[0])
            variantes += [(i, c) for c in cibles[1:]]
            continue
        rad = chercher_radical(seg, etape)
        courant = seg
        if rad:
            courant = rad[0]
            trace.append(rad[1])
        sortie.append(appliquer_regles(courant, seg, etape, "segment", trace))

    principale = appliquer_regles("-".join(sortie), forme, etape, "mot", trace)
    alternatives = []
    for i, alt in variantes:
        segs = list(sortie)
        segs[i] = alt
        alternatives.append(appliquer_regles("-".join(segs), forme, etape, "mot", []))
    return principale, alternatives, trace


def restaurer_casse(original: str, converti: str) -> str:
    lettres = [c for c in original if c.isalpha()]
    if len(lettres) > 1 and all(c.isupper() for c in lettres):
        return converti.upper()
    segs_o, segs_c = original.split("-"), converti.split("-")
    if len(segs_o) > 1 and len(segs_o) == len(segs_c):
        return "-".join(restaurer_casse(o, c) for o, c in zip(segs_o, segs_c))
    if original[:1].isupper():
        return converti[:1].upper() + converti[1:]
    return converti


def convertir_mot(mot: str, etape: Etape, apos_texte: str | None = None) -> Resultat:
    """apos_texte : apostrophe typographique du texte, pour un mot qui n'en a pas."""
    norm = normaliser(mot)
    forme, alternatives, trace = convertir_forme(norm, etape)
    apos = next((c for c in mot if c in APOSTROPHES[1:]), apos_texte)

    def habiller(f: str) -> str:
        f = restaurer_casse(mot, f)
        return f.replace("'", apos) if apos else f

    alternatives = [habiller(a) for a in dict.fromkeys(alternatives) if a != forme]
    if forme == norm:  # inchangé : on rend le mot tel quel
        return Resultat(mot, mot, alternatives, trace)
    return Resultat(mot, habiller(forme), alternatives, trace)


def appliquer_etape(texte: str, etape: Etape, marquer_ambiguites: bool) -> tuple[str, list[Resultat]]:
    """Expressions d'abord (protégées ensuite), puis conversion mot par mot."""
    # Une apostrophe ajoutée à un mot qui n'en a pas prend la forme de celles du texte.
    apos_texte = next((c for c in texte if c in APOSTROPHES[1:]), None)
    resultats: list[Resultat] = []
    morceaux = [(texte, False)]  # (texte, déjà converti par une expression)
    for expr in etape.expressions:
        suivants = []
        for t, protege in morceaux:
            if protege:
                suivants.append((t, True))
                continue
            debut = 0
            for m in expr.regex.finditer(t):
                cible = expr.remplacer(m, lambda v: convertir_mot(v, etape, apos_texte).forme, apos_texte)
                resultats.append(Resultat(m.group(), cible, [],
                                          [f"expression : {expr.source} → {expr.cible}"]))
                suivants += [(t[debut:m.start()], False), (cible, True)]
                debut = m.end()
            suivants.append((t[debut:], False))
        morceaux = suivants

    def remplacer(m: re.Match) -> str:
        res = convertir_mot(m.group(), etape, apos_texte)
        resultats.append(res)
        if marquer_ambiguites and res.alternatives:
            return "{" + "|".join([res.forme, *res.alternatives]) + "}"
        return res.forme

    texte = "".join(t if protege else MOT.sub(remplacer, t) for t, protege in morceaux)
    return texte, resultats


def convertir_texte(texte: str, source: str, cible: str, marquer_ambiguites: bool = False
                    ) -> tuple[str, list[Resultat]]:
    """Convertit un texte ; renvoie le texte converti et le détail par mot."""
    if (source, cible) not in ETAPES:
        raise ValueError(f"Aucune conversion {source} → {cible} disponible.")
    texte = unicodedata.normalize("NFC", texte)
    return appliquer_etape(texte, ETAPES[(source, cible)], marquer_ambiguites)


def autre_graphie(graphie: str) -> str:
    return "klt" if graphie == "vannetais" else "vannetais"


# ═════════════════════════════════════════════════════════════════════════════
# TESTS (tests_vannetais_klt.json, partagés avec convertisseur.js)
# ═════════════════════════════════════════════════════════════════════════════

def lancer_tests() -> int:
    tests = _lire_json(FICHIER_TESTS)["tests"]
    echecs = 0
    for t in tests:
        source, entree, attendu = t["de"], t["entree"], t["attendu"]
        cible = autre_graphie(source)
        obtenu, _ = convertir_texte(entree, source, cible)
        ok = obtenu == attendu
        echecs += not ok
        print(f"{'OK   ' if ok else 'ÉCHEC'} {source:>9} → {cible:<9} {entree!r} → {obtenu!r}"
              + ("" if ok else f"  (attendu : {attendu!r})"))
    print(f"\n{len(tests) - echecs}/{len(tests)} tests réussis.")
    return 1 if echecs else 0


# ═════════════════════════════════════════════════════════════════════════════
# LIGNE DE COMMANDE
# ═════════════════════════════════════════════════════════════════════════════

def afficher_regles(source: str, cible: str) -> None:
    etape = ETAPES[(source, cible)]
    print(f"══ {GRAPHIES[source]} → {GRAPHIES[cible]}")
    print(f"  Lexique : {len(etape.lexique)} entrées ; radicaux : {len(etape.radicaux)} ; "
          f"expressions : {len(etape.expressions)}")
    for x in etape.expressions:
        verbes = f"  [verbes : {', '.join(x.verbes)}]" if x.verbes else ""
        print(f"  expression  {x.source} → {x.cible}{verbes}")
    for r in etape.regles:
        exc = f"  [exceptions : {', '.join(sorted(r.exceptions))}]" if r.exceptions else ""
        print(f"  {r.id:<11} /{r.motif}/ → {r.remplacement!r}  ({r.nom}){exc}")
    propres = [m for m in etape.mutations if m not in MUTATIONS_COMMUNES]
    for src, cib, rad, nom in propres:
        print(f"  mutation    {src}- ← {rad}- → {cib}-  ({nom})")


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(
        description="Conversion orthographique du breton : vannetais ↔ KLT.")
    p.add_argument("texte", nargs="?", help="texte à convertir (sinon --fichier ou entrée standard)")
    p.add_argument("-f", "--fichier", help="fichier texte (UTF-8) à convertir")
    p.add_argument("-o", "--sortie", help="fichier de sortie (défaut : écran)")
    p.add_argument("--de", default="vannetais", choices=GRAPHIES,
                   help="graphie source (défaut : vannetais) ; la cible est l'autre graphie")
    p.add_argument("--trace", action="store_true",
                   help="détailler, pour chaque mot modifié, le lexique ou la règle appliqués")
    p.add_argument("--ambigus", action="store_true",
                   help="marquer les ambiguïtés dans le texte : {forme1|forme2}")
    p.add_argument("--regles", action="store_true", help="lister les règles de la conversion")
    p.add_argument("--tests", action="store_true", help="lancer les tests intégrés")
    args = p.parse_args(argv)
    source, cible = args.de, autre_graphie(args.de)

    if args.tests:
        return lancer_tests()
    if args.regles:
        afficher_regles(source, cible)
        return 0

    if args.texte is not None:
        texte = args.texte
    elif args.fichier:
        with open(args.fichier, encoding="utf-8") as fh:
            texte = fh.read()
    else:
        texte = sys.stdin.read()

    converti, resultats = convertir_texte(texte, source, cible, args.ambigus)
    if args.sortie:
        with open(args.sortie, "w", encoding="utf-8") as fh:
            fh.write(converti)
    else:
        sys.stdout.write(converti if converti.endswith("\n") else converti + "\n")

    if args.trace:
        sys.stdout.flush()  # le texte converti d'abord, la trace ensuite
        vus = set()
        for r in resultats:
            if (r.forme != r.source or r.alternatives or r.trace) and r.source not in vus:
                vus.add(r.source)
                alt = f"   (aussi possible : {', '.join(r.alternatives)})" if r.alternatives else ""
                print(f"{r.source} → {r.forme}{alt}", file=sys.stderr)
                for ligne in r.trace:
                    print(f"    · {ligne}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
