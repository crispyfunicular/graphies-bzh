/**
 * convertisseur.js – conversion orthographique du breton : vannetais ↔ KLT
 *
 * Moteur de la page web : portage en JavaScript de correspondance.py, avec les
 * mêmes données (rules_vannetais_klt.json, lexicon_vannetais_klt.json), le même
 * algorithme et les mêmes résultats. Toute modification de l'algorithme doit être
 * faite dans les deux fichiers ; tests_vannetais_klt.json sert aux deux (node tests.js).
 *
 * Les motifs des règles sont écrits en syntaxe Python : regexPythonVersJs les
 * traduit en JavaScript.
 *
 * Usage :
 *     const convertisseur = creerConvertisseur(regles, lexique);  // objets JSON lus
 *     const { texte, resultats, segments } = convertisseur.convertir("get labour", "vannetais");
 */

const APOSTROPHES = "'’ʼ";
const APOSTROPHES_TYPO = APOSTROPHES.slice(1);
const GRAPHIES = ["vannetais", "klt"];

// Une lettre : équivalent de [^\W\d_] en Python.
const LETTRE = "[\\p{L}\\p{Nl}\\p{No}]";
// Un caractère de mot : équivalent de \w en Python.
const CAR_MOT = "\\p{L}\\p{N}_";

const MOT = new RegExp(
  `(?:[cC][${APOSTROPHES}][hH]|${LETTRE})+(?:[-‐‑](?:[cC][${APOSTROPHES}][hH]|${LETTRE})+)*`, "gu");

// Mutations consonantiques initiales :
// [initiale mutée dans la source, initiale mutée dans la cible, initiale radicale, nom]
const MUTATIONS_COMMUNES = [
  ["c'h", "c'h", "k", "spirantisation k → c'h"], ["c'h", "c'h", "g", "adoucissement g → c'h"],
  ["w", "w", "gw", "adoucissement gw → w"],
  ["z", "z", "d", "adoucissement d → z"], ["z", "z", "t", "spirantisation t → z"],
  ["v", "v", "b", "adoucissement b → v"], ["v", "v", "m", "adoucissement m → v"],
  ["f", "f", "p", "spirantisation p → f"],
  ["g", "g", "k", "adoucissement k → g"], ["b", "b", "p", "adoucissement p → b"],
  ["d", "d", "t", "adoucissement t → d"],
  ["p", "p", "b", "durcissement b → p"], ["t", "t", "d", "durcissement d → t"],
  ["k", "k", "g", "durcissement g → k"],
];

export function autreGraphie(graphie) {
  return graphie === "vannetais" ? "klt" : "vannetais";
}


// ═════════════════════════════════════════════════════════════════════════════
// EXPRESSIONS RÉGULIÈRES : DE PYTHON À JAVASCRIPT
// ═════════════════════════════════════════════════════════════════════════════

const SYNTAXE_JS = "^$\\.*+?()[]{}|/";
const FRONTIERE = `(?:(?<=[${CAR_MOT}])(?![${CAR_MOT}])|(?<![${CAR_MOT}])(?=[${CAR_MOT}]))`;
const NON_FRONTIERE = `(?:(?<=[${CAR_MOT}])(?=[${CAR_MOT}])|(?<![${CAR_MOT}])(?![${CAR_MOT}]))`;

/**
 * Traduit un motif Python (module re) en motif JavaScript (drapeau u), en gardant
 * le sens Unicode de \w, \d, \b, les groupes nommés (?P<nom>…) et les accolades
 * littérales. Les options en ligne comme (?i) ne sont pas prises en charge.
 */
function regexPythonVersJs(motif) {
  let js = "";
  let classe = false;       // à l'intérieur de […]
  let debutClasse = false;  // juste après [ ou [^ : un ] y est littéral
  for (let i = 0; i < motif.length; i++) {
    const c = motif[i];
    if (c === "\\") {
      const d = motif[++i] ?? "";
      if (d === "w") js += classe ? CAR_MOT : `[${CAR_MOT}]`;
      else if (d === "W" && !classe) js += `[^${CAR_MOT}]`;
      else if (d === "d") js += "\\p{Nd}";
      else if (d === "D") js += "\\P{Nd}";
      else if (d === "b" && !classe) js += FRONTIERE;
      else if (d === "B" && !classe) js += NON_FRONTIERE;
      else if (d === "A" && !classe) js += "^";
      else if (d === "Z" && !classe) js += "$";
      else if (/[\p{L}\p{N}]/u.test(d) || SYNTAXE_JS.includes(d) || (classe && d === "-")) js += "\\" + d;
      else js += d;  // \' \: \- … : caractère littéral (échappement refusé par le drapeau u)
      debutClasse = false;
      continue;
    }
    if (classe) {
      if (c === "]" && !debutClasse) classe = false;
      js += c === "]" && debutClasse ? "\\]" : c === "[" ? "\\[" : c;
      debutClasse = false;
      continue;
    }
    if (c === "[") {
      classe = debutClasse = true;
      js += c;
      if (motif[i + 1] === "^") js += motif[++i];
      continue;
    }
    if (c === "{") {
      const quantificateur = /^\{(\d*)(,\d*)?\}/.exec(motif.slice(i));
      if (quantificateur && (quantificateur[1] || quantificateur[2] !== undefined)) {
        js += `{${quantificateur[1] || "0"}${quantificateur[2] ?? ""}}`;
        i += quantificateur[0].length - 1;
      } else {
        js += "\\{";
      }
      continue;
    }
    if (c === "}" || c === "]") { js += "\\" + c; continue; }
    if (motif.startsWith("(?P<", i)) { js += "(?<"; i += 3; continue; }
    if (motif.startsWith("(?P=", i)) {
      const fin = motif.indexOf(")", i);
      js += `\\k<${motif.slice(i + 4, fin)}>`;
      i = fin;
      continue;
    }
    if (motif.startsWith("(?#", i)) { i = motif.indexOf(")", i); continue; }
    js += c;
  }
  return js;
}

const ECHAPPEMENTS = { "\\": "\\", n: "\n", t: "\t", r: "\r", f: "\f", v: "\v", a: "\x07", b: "\b" };

/** Texte de remplacement Python (\1, \g<nom>) → fonction (correspondance) → texte. */
function compilerRemplacement(modele, idRegle) {
  const morceaux = [];  // textes littéraux et références de groupe { groupe }
  let litteral = "";
  for (let i = 0; i < modele.length; i++) {
    const c = modele[i];
    if (c !== "\\") { litteral += c; continue; }
    const suite = modele.slice(i + 1);
    const ref = /^g<([^>]*)>/.exec(suite) || /^([1-9]\d?)/.exec(suite);
    if (ref) {
      morceaux.push(litteral, { groupe: /^\d+$/.test(ref[1]) ? Number(ref[1]) : ref[1] });
      litteral = "";
      i += ref[0].length;
    } else if (Object.hasOwn(ECHAPPEMENTS, suite[0] ?? "")) {
      litteral += ECHAPPEMENTS[suite[0]];
      i++;
    } else if (/^[A-Za-z]/.test(suite)) {
      throw new Error(`Règle ${idRegle} : échappement inconnu \\${suite[0]} dans le remplacement`);
    } else {
      litteral += c;  // comme Python : \& reste \&
    }
  }
  morceaux.push(litteral);
  return (m) => morceaux.map((x) => {
    if (typeof x === "string") return x;
    return (typeof x.groupe === "number" ? m[x.groupe] : m.groups?.[x.groupe]) ?? "";
  }).join("");
}

/** Comme re.sub de Python : remplace toutes les occurrences du motif de la règle. */
function substituer(regle, texte) {
  let sortie = "";
  let fin = 0;
  for (const m of texte.matchAll(regle.regex)) {
    sortie += texte.slice(fin, m.index) + regle.remplacer(m);
    fin = m.index + m[0].length;
  }
  return sortie + texte.slice(fin);
}

function echapper(texte) {
  return texte.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
}


// ═════════════════════════════════════════════════════════════════════════════
// STRUCTURES
// ═════════════════════════════════════════════════════════════════════════════

function creerRegle({ id, nom, motif, remplacement, portee = "segment", exceptions = [] }) {
  let regex;
  try {
    regex = new RegExp(regexPythonVersJs(motif), "gu");
  } catch (err) {
    throw new Error(`Règle ${id} : motif invalide /${motif}/ (${err.message})`);
  }
  return {
    id, nom, motif, portee, regex,
    remplacer: compilerRemplacement(remplacement, id),
    exceptions: new Set(exceptions.map((e) => e.toLowerCase())),
  };
}

/** Correspondance de plusieurs mots, avec éventuellement une case {verbe}. */
function creerExpression(source, cible, verbes = []) {
  let motif = echapper(source.toLowerCase()).replaceAll(" ", "\\s+").replaceAll("'", `[${APOSTROPHES}]`);
  if (source.includes("{verbe}")) {
    if (!verbes.length) throw new Error(`Expression « ${source} » : liste « verbes » vide.`);
    const choix = [...verbes].sort((a, b) => b.length - a.length).map(echapper).join("|");
    motif = motif.replaceAll(echapper("{verbe}"), `(?<verbe>${choix})`);
  }
  return { source, cible, verbes, regex: new RegExp(`(?<!${LETTRE})${motif}(?!${LETTRE})`, "giu") };
}

function remplacerExpression(expr, m, convertirVerbe) {
  let sortie = expr.cible;
  if (m.groups && "verbe" in m.groups) {
    sortie = sortie.replaceAll("{verbe}", () => convertirVerbe(m.groups.verbe));
  }
  if (commenceParMajuscule(m[0])) sortie = majusculeInitiale(sortie);
  const apos = [...m[0]].find((c) => APOSTROPHES_TYPO.includes(c));
  return apos ? sortie.replaceAll("'", apos) : sortie;
}

/** Mutations propres à une étape, puis mutations communes non redéfinies. */
function mutationsAvec(propres) {
  const redefinies = new Set(propres.map((m) => m[0]));
  return [...propres, ...MUTATIONS_COMMUNES.filter((m) => !redefinies.has(m[0]))];
}


// ═════════════════════════════════════════════════════════════════════════════
// CHARGEMENT DES DONNÉES JSON
// ═════════════════════════════════════════════════════════════════════════════

const liste = (x) => (Array.isArray(x) ? x : [x]);

/** Étapes vannetais → KLT et KLT → vannetais, indexées par graphie source. */
function creerEtapes(regles, lexique) {
  const etapes = new Map();
  for (const src of GRAPHIES) {
    const cib = autreGraphie(src);
    const sens = `vers_${cib}`;
    const actif = (e) => ["les_deux", sens].includes("sens" in e ? e.sens : "les_deux");

    const etape = {
      lexique: new Map(), radicaux: new Map(), radicauxTries: [],
      exceptionsRadicaux: new Set(lexique.exceptions_radicaux?.[sens] ?? []),
      regles: [], expressions: [], mutations: [],
    };
    for (const e of (lexique.mots ?? []).filter(actif)) {
      for (const forme of liste(e[src])) {
        const cle = forme.toLowerCase();
        if (!etape.lexique.has(cle)) etape.lexique.set(cle, []);
        const cibles = etape.lexique.get(cle);
        cibles.push(...liste(e[cib]).filter((c) => !cibles.includes(c)));
      }
    }
    for (const e of (lexique.radicaux ?? []).filter(actif)) {
      const cle = e[src].toLowerCase();
      if (!etape.radicaux.has(cle)) etape.radicaux.set(cle, liste(e[cib])[0]);
    }
    etape.radicauxTries = [...etape.radicaux.keys()].sort((a, b) => b.length - a.length);
    for (const e of (lexique.expressions ?? []).filter(actif)) {
      etape.expressions.push(creerExpression(e[src], e[cib], e.verbes ?? []));
    }
    try {
      etape.regles = (regles[sens] ?? []).map(creerRegle);
    } catch (err) {
      throw new Error(`rules_vannetais_klt.json : ${err.message}`);
    }
    etape.mutations = mutationsAvec((regles.mutations?.[sens] ?? []).map(
      (m) => [m.initiale_source, m.initiale_cible, m.radicale, m.nom]));
    etapes.set(src, etape);
  }
  return etapes;
}


// ═════════════════════════════════════════════════════════════════════════════
// MOTEUR
// ═════════════════════════════════════════════════════════════════════════════

function normaliser(mot) {
  mot = mot.normalize("NFC");
  for (const a of APOSTROPHES_TYPO) mot = mot.replaceAll(a, "'");
  return mot.replace(/[‐‑]/g, "-").toLowerCase();
}

function commenceParMajuscule(texte) {
  return /^\p{Uppercase}/u.test(texte);
}

function majusculeInitiale(texte) {
  if (!texte) return texte;
  const premier = String.fromCodePoint(texte.codePointAt(0));
  return premier.toUpperCase() + texte.slice(premier.length);
}

/** Radicaux possibles d'une forme mutée : [radical, initiale mutée cible, initiale radicale, nom]. */
function demutations(forme, mutations) {
  const sortie = [];
  for (const [muteeSrc, muteeCib, radicale, nom] of mutations) {
    if (forme.startsWith(muteeSrc) && forme.length > muteeSrc.length) {
      sortie.push([radicale + forme.slice(muteeSrc.length), muteeCib, radicale, nom]);
    }
  }
  return sortie;
}

function chercherLexique(forme, etape) {
  const lexique = etape.lexique;
  if (lexique.has(forme)) {
    const cibles = lexique.get(forme);
    return [cibles, `lexique : ${forme} → ${cibles.join(" | ")}`];
  }
  for (const [radical, mutee, initiale, nom] of demutations(forme, etape.mutations)) {
    if (!lexique.has(radical)) continue;
    const formes = lexique.get(radical);
    const cibles = formes.filter((c) => c.startsWith(initiale)).map((c) => mutee + c.slice(initiale.length));
    if (cibles.length) {
      return [cibles, `lexique, forme mutée (${nom}) : ${forme} ← ${radical} → ${formes.join(" | ")}, `
                      + `mutation réappliquée → ${cibles.join(" | ")}`];
    }
  }
  return null;
}

function chercherRadical(forme, etape) {
  const candidats = [[forme, null, null, null], ...demutations(forme, etape.mutations)];
  for (const [radicalMot, mutee, initiale, nom] of candidats) {
    if (etape.exceptionsRadicaux.has(radicalMot)) return null;
    for (const rad of etape.radicauxTries) {
      if (!radicalMot.startsWith(rad)) continue;
      const cible = etape.radicaux.get(rad);
      const nouveau = cible + radicalMot.slice(rad.length);
      if (mutee === null) return [nouveau, `radical : ${rad}- → ${cible}- : ${forme} → ${nouveau}`];
      if (nouveau.startsWith(initiale)) {
        const remute = mutee + nouveau.slice(initiale.length);
        return [remute, `radical, forme mutée (${nom}) : ${rad}- → ${cible}- : ${forme} → ${remute}`];
      }
    }
  }
  return null;
}

function appliquerRegles(forme, origine, etape, portee, trace) {
  const bloquants = new Set([origine, ...demutations(origine, etape.mutations).map((d) => d[0])]);
  for (const regle of etape.regles) {
    if (regle.portee !== portee) continue;
    const nouveau = substituer(regle, forme);
    if (nouveau === forme) continue;
    if ([...regle.exceptions].some((e) => bloquants.has(e))) {
      trace.push(`règle ${regle.id} bloquée (exception : ${origine})`);
      continue;
    }
    trace.push(`règle ${regle.id} (${regle.nom}) : ${forme} → ${nouveau}`);
    forme = nouveau;
  }
  return forme;
}

/** Convertit une forme normalisée (minuscules) : [forme, alternatives, trace]. */
function convertirForme(forme, etape) {
  const trace = [];
  const trouve = chercherLexique(forme, etape);
  if (trouve) {  // mot entier dans le lexique : aucune règle ne s'applique
    const [cibles, explication] = trouve;
    return [cibles[0], cibles.slice(1), [explication]];
  }

  const segments = forme.split("-");
  const sortie = [];
  const variantes = [];
  segments.forEach((seg, i) => {
    const trouveSeg = segments.length > 1 ? chercherLexique(seg, etape) : null;
    if (trouveSeg) {
      const [cibles, explication] = trouveSeg;
      trace.push(explication);
      sortie.push(cibles[0]);
      for (const c of cibles.slice(1)) variantes.push([i, c]);
      return;
    }
    const rad = chercherRadical(seg, etape);
    let courant = seg;
    if (rad) {
      courant = rad[0];
      trace.push(rad[1]);
    }
    sortie.push(appliquerRegles(courant, seg, etape, "segment", trace));
  });

  const principale = appliquerRegles(sortie.join("-"), forme, etape, "mot", trace);
  const alternatives = variantes.map(([i, alt]) => {
    const segs = [...sortie];
    segs[i] = alt;
    return appliquerRegles(segs.join("-"), forme, etape, "mot", []);
  });
  return [principale, alternatives, trace];
}

function restaurerCasse(original, converti) {
  const lettres = [...original].filter((c) => /\p{L}/u.test(c));
  if (lettres.length > 1 && lettres.every((c) => /\p{Uppercase}/u.test(c))) return converti.toUpperCase();
  const segsO = original.split("-");
  const segsC = converti.split("-");
  if (segsO.length > 1 && segsO.length === segsC.length) {
    return segsO.map((o, i) => restaurerCasse(o, segsC[i])).join("-");
  }
  if (commenceParMajuscule(original)) return majusculeInitiale(converti);
  return converti;
}

/** Résultat pour un mot : { source, forme, alternatives, trace }. */
function convertirMot(mot, etape) {
  const norm = normaliser(mot);
  const [forme, alternatives, trace] = convertirForme(norm, etape);
  const apos = [...mot].find((c) => APOSTROPHES_TYPO.includes(c));
  const habiller = (f) => {
    f = restaurerCasse(mot, f);
    return apos ? f.replaceAll("'", apos) : f;
  };
  const alts = [...new Set(alternatives)].filter((a) => a !== forme).map(habiller);
  if (forme === norm) return { source: mot, forme: mot, alternatives: alts, trace };  // inchangé
  return { source: mot, forme: habiller(forme), alternatives: alts, trace };
}

/**
 * Expressions d'abord (protégées ensuite), puis conversion mot par mot.
 * Renvoie le texte converti, le détail par mot (resultats) et le texte découpé en
 * segments { texte, resultat } : resultat vaut null pour ce qui n'est pas un mot.
 */
function appliquerEtape(texte, etape, marquerAmbiguites) {
  const resultats = [];
  let morceaux = [{ texte, protege: false, resultat: null }];
  for (const expr of etape.expressions) {
    const suivants = [];
    for (const morceau of morceaux) {
      if (morceau.protege) {
        suivants.push(morceau);
        continue;
      }
      const t = morceau.texte;
      let debut = 0;
      for (const m of t.matchAll(expr.regex)) {
        const cible = remplacerExpression(expr, m, (v) => convertirMot(v, etape).forme);
        const resultat = { source: m[0], forme: cible, alternatives: [],
                           trace: [`expression : ${expr.source} → ${expr.cible}`] };
        resultats.push(resultat);
        suivants.push({ texte: t.slice(debut, m.index), protege: false, resultat: null },
                      { texte: cible, protege: true, resultat });
        debut = m.index + m[0].length;
      }
      suivants.push({ texte: t.slice(debut), protege: false, resultat: null });
    }
    morceaux = suivants;
  }

  const segments = [];
  for (const morceau of morceaux) {
    if (morceau.protege) {
      segments.push({ texte: morceau.texte, resultat: morceau.resultat });
      continue;
    }
    const t = morceau.texte;
    let debut = 0;
    for (const m of t.matchAll(MOT)) {
      const resultat = convertirMot(m[0], etape);
      resultats.push(resultat);
      if (m.index > debut) segments.push({ texte: t.slice(debut, m.index), resultat: null });
      const forme = marquerAmbiguites && resultat.alternatives.length
        ? `{${[resultat.forme, ...resultat.alternatives].join("|")}}`
        : resultat.forme;
      segments.push({ texte: forme, resultat });
      debut = m.index + m[0].length;
    }
    if (debut < t.length) segments.push({ texte: t.slice(debut), resultat: null });
  }
  return { texte: segments.map((s) => s.texte).join(""), resultats, segments };
}

/**
 * Prépare la conversion à partir des deux fichiers JSON (déjà lus).
 * Lève une erreur si une règle ou une expression est invalide.
 */
export function creerConvertisseur(regles, lexique) {
  const etapes = creerEtapes(regles, lexique);
  return {
    /** Convertit un texte de la graphie source vers l'autre graphie. */
    convertir(texte, source, marquerAmbiguites = false) {
      const etape = etapes.get(source);
      if (!etape) throw new Error(`Graphie inconnue : ${source}`);
      return appliquerEtape(texte.normalize("NFC"), etape, marquerAmbiguites);
    },
  };
}
