// fonctionnement.js — remplit les tableaux de la page Fonctionnement à partir des
// fichiers de données : ils restent à jour quand on enrichit les règles ou le lexique.

const $ = (id) => document.getElementById(id);

const SENS = { vers_klt: "vers le KLT seulement", vers_vannetais: "vers le vannetais seulement" };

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
  return element("table", [
    element("thead", element("tr", entetes.map((t) => element("th", t)))),
    element("tbody", lignes.map((cellules) => element("tr", cellules.map((c) => element("td", c))))),
  ]);
}

function tableauRegles(regles) {
  return tableau(["Règle", "Effet", "Motif", "Exceptions"], regles.map((r) => [
    [code(r.id), ...aValider(r)],
    [r.nom, ...note(r.note)],
    [code(r.motif), " → ", code(r.remplacement)],
    r.exceptions?.length ? breton(r.exceptions) : "—",
  ]));
}

/** Mutations des deux sens, regroupées : [initiale vannetaise, initiale KLT, radicale, nom, sens]. */
function tableauMutations(mutations) {
  const lignes = new Map();
  const ajouter = (vannetais, klt, m, sens) => {
    const cle = [vannetais, klt, m.radicale].join("|");
    const ligne = lignes.get(cle);
    if (ligne) ligne.sens.add(sens);
    else lignes.set(cle, { vannetais, klt, radicale: m.radicale, nom: m.nom, sens: new Set([sens]) });
  };
  for (const m of mutations?.vers_klt ?? []) ajouter(m.initiale_source, m.initiale_cible, m, "vers_klt");
  for (const m of mutations?.vers_vannetais ?? []) ajouter(m.initiale_cible, m.initiale_source, m, "vers_vannetais");
  return tableau(["Vannetais", "KLT", "Initiale non mutée", "Mutation"], [...lignes.values()].map((l) => [
    breton(`${l.vannetais}-`),
    breton(`${l.klt}-`),
    breton(`${l.radicale}-`),
    [l.nom, ...note(l.sens.size === 1 ? SENS[[...l.sens][0]] : "")],
  ]));
}

function tableauLexique(entrees, avecCategorie) {
  const entetes = ["Vannetais", "KLT", avecCategorie ? "Catégorie" : "Remarque"];
  return tableau(entetes, entrees.map((e) => [
    breton(e.vannetais),
    breton(e.klt),
    [
      ...(avecCategorie && e.categorie ? [e.categorie] : []),
      ...aValider(e),
      ...note([SENS[e.sens], e.verbes && `verbes : ${e.verbes.join(", ")}`, e.note].filter(Boolean).join(" · ")),
    ],
  ]));
}

async function demarrer() {
  let regles, lexique;
  try {
    [regles, lexique] = await Promise.all([
      chargerJson("rules_vannetais_klt.json"),
      chargerJson("lexicon_vannetais_klt.json"),
    ]);
  } catch (err) {
    if (location.protocol === "file:") return;  // le message affiché par la page suffit
    $("etat-donnees").textContent = `Impossible de charger les données : ${err.message}`;
    return;
  }

  const mots = lexique.mots ?? [];
  const radicaux = lexique.radicaux ?? [];
  const expressions = lexique.expressions ?? [];
  const versKlt = regles.vers_klt ?? [];
  const versVannetais = regles.vers_vannetais ?? [];

  $("resume").textContent = `Les données comptent ${versKlt.length} règles vers le KLT, `
    + `${versVannetais.length} vers le vannetais, et un lexique de ${mots.length} mots, `
    + `${radicaux.length} radicaux et ${expressions.length} expressions.`;
  $("regles-klt").replaceChildren(tableauRegles(versKlt));
  $("regles-vannetais").replaceChildren(tableauRegles(versVannetais));
  $("mutations").replaceChildren(tableauMutations(regles.mutations));
  $("mots").replaceChildren(tableauLexique(mots, true));
  $("radicaux").replaceChildren(tableauLexique(radicaux, false));
  $("expressions").replaceChildren(tableauLexique(expressions, false));
  $("nb-mots").textContent = mots.length;
  $("nb-radicaux").textContent = radicaux.length;
  $("nb-expressions").textContent = expressions.length;

  $("etat-donnees").hidden = true;
  $("donnees").hidden = false;
}

demarrer();
