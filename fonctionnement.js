// fonctionnement.js – remplit les tableaux de la page Fonctionnement à partir des
// fichiers de données (graphies.json, règles et lexique de chaque paire, variantes
// dialectales) : ils restent à jour quand on enrichit les données.

const $ = (id) => document.getElementById(id);

async function chargerJson(fichier) {
  const reponse = await fetch(fichier);
  if (!reponse.ok) throw new Error(`${fichier} : ${reponse.status} ${reponse.statusText}`);
  try {
    return await reponse.json();
  } catch (err) {
    throw new Error(`${fichier} : JSON invalide (${err.message})`);
  }
}

/** Élément HTML ; contenu : texte, nœud ou liste de textes et de nœuds. */
function element(balise, contenu, classe) {
  const el = document.createElement(balise);
  if (classe) el.className = classe;
  el.append(...[].concat(contenu ?? []));
  return el;
}

const code = (texte) => element("code", texte);
const note = (texte) => (texte ? [element("span", texte, "note")] : []);
const aValider = (entree) => (entree.source === "ajout" ? [" ", element("span", "à valider", "badge")] : []);

/** Forme(s) bretonne(s) en italique ; une liste devient « a, b ». */
function breton(formes) {
  const el = element("i", [].concat(formes).join(", "));
  el.lang = "br";
  return el;
}

function tableau(entetes, lignes) {
  return element("div", element("table", [
    element("thead", element("tr", entetes.map((t) => element("th", t)))),
    element("tbody", lignes.map((cellules) => element("tr", cellules.map((c) => element("td", c))))),
  ]), "tableau");
}

function tableauRegles(regles) {
  return tableau(["Règle", "Effet", "Motif", "Exceptions"], regles.map((r) => [
    [code(r.id), ...aValider(r)],
    [r.nom, ...note(r.note)],
    [code(r.motif), " → ", code(r.remplacement)],
    r.exceptions?.length ? breton(r.exceptions) : "–",
  ]));
}

/**
 * Mutations des deux sens, regroupées. a, b : ids des deux graphies ; noms : leurs noms.
 * Une ligne : initiale mutée en a et en b, initiale non mutée (en a / en b si elle diffère).
 */
function tableauMutations(mutations, a, b, noms, dansPhrase, deuxSens) {
  const lignes = new Map();
  const ajouter = (ligne, sens) => {
    const cle = [ligne.mA, ligne.mB, ligne.rA, ligne.rB].join("|");
    if (lignes.has(cle)) lignes.get(cle).sens.add(sens);
    else lignes.set(cle, { ...ligne, sens: new Set([sens]) });
  };
  for (const m of mutations?.[`vers_${b}`] ?? []) {
    ajouter({ mA: m.initiale_source, mB: m.initiale_cible, rA: m.radicale, rB: m.radicale_cible ?? m.radicale, nom: m.nom }, b);
  }
  for (const m of mutations?.[`vers_${a}`] ?? []) {
    ajouter({ mA: m.initiale_cible, mB: m.initiale_source, rA: m.radicale_cible ?? m.radicale, rB: m.radicale, nom: m.nom }, a);
  }
  return tableau([noms[a], noms[b], "Initiale non mutée", "Mutation"], [...lignes.values()].map((l) => [
    breton(`${l.mA}-`),
    breton(`${l.mB}-`),
    l.rA === l.rB ? breton(`${l.rA}-`) : [breton(`${l.rA}-`), ` (${noms[a]}), `, breton(`${l.rB}-`), ` (${noms[b]})`],
    [l.nom, ...note(deuxSens && l.sens.size === 1 ? `vers le ${dansPhrase[[...l.sens][0]]} seulement` : "")],
  ]));
}

function tableauLexique(entrees, a, b, noms, dansPhrase, avecCategorie, deuxSens) {
  const entetes = [noms[a], noms[b], avecCategorie ? "Catégorie" : "Remarque"];
  return tableau(entetes, entrees.map((e) => {
    const sens = deuxSens && e.sens && e.sens !== "les_deux" ? `vers le ${dansPhrase[e.sens.replace(/^vers_/, "")]} seulement` : "";
    return [
      breton(e[a]),
      breton(e[b]),
      [
        ...(avecCategorie && e.categorie ? [e.categorie] : []),
        ...aValider(e),
        ...note([sens, e.verbes && `verbes : ${e.verbes.join(", ")}`, e.note].filter(Boolean).join(" · ")),
      ],
    ];
  }));
}

const compte = (n, singulier, pluriel) => `${n} ${n > 1 ? pluriel : singulier}`;

/** Section d'une paire : règles de chaque sens, mutations, lexique. */
function sectionPaire(paire, regles, lexique, noms, dansPhrase) {
  const [a, b] = paire.graphies;
  const sens = [[a, b], [b, a]].filter(([, cib]) => !paire.sens || paire.sens.includes(`vers_${cib}`));
  const deuxSens = sens.length === 2;
  const mots = lexique.mots ?? [];
  const radicaux = lexique.radicaux ?? [];
  const expressions = lexique.expressions ?? [];

  const contenu = [element("h3", `${noms[a]} ${deuxSens ? "↔" : "→"} ${noms[deuxSens ? b : sens[0][1]]}`)];
  if (paire.provisoire) contenu.push(element("p", "Données expérimentales, tirées de quelques exemples et encore à valider.", "note"));
  const nbRegles = sens.map(([, cib]) => `${compte((regles[`vers_${cib}`] ?? []).length, "règle", "règles")} vers le ${dansPhrase[cib]}`);
  const nbLexique = [compte(mots.length, "mot", "mots"), compte(radicaux.length, "radical", "radicaux"),
                     compte(expressions.length, "expression", "expressions")].filter((x, i) => i === 0 || !x.startsWith("0 "));
  const lexiqueEnClair = nbLexique.length > 1 ? `${nbLexique.slice(0, -1).join(", ")} et ${nbLexique.at(-1)}` : nbLexique[0];
  contenu.push(element("p", `${nbRegles.join(", ")} ; un lexique de ${lexiqueEnClair}.`));

  for (const [, cib] of sens) {
    contenu.push(element("h4", `Règles vers le ${dansPhrase[cib]}`));
    if (regles.notes?.[`vers_${cib}`]) contenu.push(element("p", regles.notes[`vers_${cib}`], "note"));
    contenu.push(tableauRegles(regles[`vers_${cib}`] ?? []));
  }
  if (sens.some(([, cib]) => regles.mutations?.[`vers_${cib}`]?.length)) {
    contenu.push(element("h4", "Mutations propres à ces graphies"));
    contenu.push(tableauMutations(regles.mutations, a, b, noms, dansPhrase, deuxSens));
  }
  contenu.push(element("h4", "Lexique"));
  for (const [titre, entrees, avecCategorie] of [["Mots", mots, true], ["Radicaux", radicaux, false], ["Expressions", expressions, false]]) {
    if (!entrees.length) continue;
    contenu.push(element("details", [
      element("summary", `${titre} (${entrees.length})`),
      tableauLexique(entrees, a, b, noms, dansPhrase, avecCategorie, deuxSens),
    ]));
  }
  return element("div", contenu, "paire");
}

function tableauVariantes(variantes) {
  return tableau(["Forme dialectale", "Forme courante", "Aire"], (variantes.variantes ?? []).map((v) => [
    [breton(v.forme), ...aValider(v)],
    breton(v.courante),
    v.aire,
  ]));
}

async function demarrer() {
  let config, paires, variantes;
  try {
    config = await chargerJson("graphies.json");
    [paires, variantes] = await Promise.all([
      Promise.all(config.paires.map((p) => Promise.all([chargerJson(p.regles), chargerJson(p.lexique)]))),
      chargerJson(config.variantes_dialectales),
    ]);
  } catch (err) {
    if (location.protocol === "file:") return;  // le message affiché par la page suffit
    $("etat-donnees").textContent = `Impossible de charger les données : ${err.message}`;
    return;
  }

  const noms = Object.fromEntries(config.graphies.map((g) => [g.id, g.nom]));
  const dansPhrase = Object.fromEntries(config.graphies.map((g) => [
    g.id, g.nom === g.nom.toUpperCase() ? g.nom : g.nom[0].toLowerCase() + g.nom.slice(1)]));
  $("donnees").replaceChildren(...config.paires.map((p, i) => sectionPaire(p, paires[i][0], paires[i][1], noms, dansPhrase)));
  $("variantes").replaceChildren(tableauVariantes(variantes));

  $("etat-donnees").hidden = true;
  $("donnees").hidden = false;
}

demarrer();
