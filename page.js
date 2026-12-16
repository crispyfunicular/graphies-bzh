// page.js — interface de la page web : charge les données, convertit pendant la
// frappe, inverse le sens, propose des exemples, copie le résultat et affiche le
// détail des modifications.

import { autreGraphie, creerConvertisseur } from "./convertisseur.js";

const LIBELLES = {
  vannetais: { nom: "Vannetais", precision: "Herrieu / Dihunamb", consigne: "Tapez ou collez un texte en vannetais…" },
  klt: { nom: "KLT", precision: "1908", consigne: "Tapez ou collez un texte en KLT…" },
};

const $ = (id) => document.getElementById(id);
const etat = $("etat");
const entree = $("entree");
const sortie = $("sortie");
const copier = $("copier");

let convertisseur;
let source = "vannetais";
let texteConverti = "";

async function chargerJson(fichier) {
  const reponse = await fetch(fichier);
  if (!reponse.ok) throw new Error(`${fichier} : ${reponse.status} ${reponse.statusText}`);
  try {
    return await reponse.json();
  } catch (err) {
    throw new Error(`${fichier} : JSON invalide (${err.message})`);
  }
}

function element(balise, texte, classe) {
  const el = document.createElement(balise);
  if (texte !== undefined) el.textContent = texte;
  if (classe) el.className = classe;
  return el;
}

function afficherLibelles() {
  for (const [id, graphie] of [["nom-source", source], ["nom-cible", autreGraphie(source)]]) {
    const { nom, precision } = LIBELLES[graphie];
    $(id).replaceChildren(nom, element("small", precision));
  }
  entree.placeholder = LIBELLES[source].consigne;
}

/** Un morceau du texte converti : texte simple, ou mot mis en évidence. */
function rendreSegment({ texte, resultat }) {
  const modifie = resultat && resultat.forme !== resultat.source;
  const ambigu = resultat && resultat.alternatives.length > 0;
  if (!modifie && !ambigu) return document.createTextNode(texte);
  const span = element("span", texte, [modifie && "modifie", ambigu && "ambigu"].filter(Boolean).join(" "));
  span.title = `${resultat.source} → ${resultat.forme}`
    + (ambigu ? `\nAussi possible : ${resultat.alternatives.join(", ")}` : "");
  return span;
}

/** Même contenu que l'option --trace de correspondance.py. */
function rendreDetail(resultats) {
  const vus = new Set();
  const items = [];
  for (const r of resultats) {
    if ((r.forme === r.source && !r.alternatives.length && !r.trace.length) || vus.has(r.source)) continue;
    vus.add(r.source);
    const li = element("li");
    li.append(element("strong", r.source), " → ", element("strong", r.forme));
    if (r.alternatives.length) {
      li.append(" ", element("span", `(aussi possible : ${r.alternatives.join(", ")})`, "alternatives"));
    }
    if (r.trace.length) {
      const ul = element("ul");
      ul.append(...r.trace.map((ligne) => element("li", ligne)));
      li.append(ul);
    }
    items.push(li);
  }
  $("liste-modifs").replaceChildren(...items);
  $("nb-modifs").textContent = items.length;
}

function convertir() {
  const { texte, resultats, segments } = convertisseur.convertir(entree.value, source);
  texteConverti = texte;
  sortie.replaceChildren(...segments.map(rendreSegment));
  rendreDetail(resultats);
}

/** Bouton d'exemple : règle le sens, remplit le texte et ouvre le détail des modifications. */
function essayerExemple(bouton) {
  source = bouton.dataset.de;
  entree.value = bouton.querySelector(".texte").textContent;
  afficherLibelles();
  convertir();
  $("detail").open = true;
}

function inverser() {
  source = autreGraphie(source);
  entree.value = texteConverti;
  afficherLibelles();
  convertir();
  entree.focus();
}

let minuterie;
function signaler(message) {
  copier.textContent = message;
  clearTimeout(minuterie);
  minuterie = setTimeout(() => { copier.textContent = "Copier"; }, 1500);
}

async function copierResultat() {
  try {
    await navigator.clipboard.writeText(texteConverti);
    signaler("Copié");
  } catch {
    // Presse-papiers indisponible (page non sécurisée…) : on sélectionne le texte.
    const plage = document.createRange();
    plage.selectNodeContents(sortie);
    getSelection().removeAllRanges();
    getSelection().addRange(plage);
    signaler("Ctrl+C pour copier");
  }
}

async function demarrer() {
  try {
    const [regles, lexique] = await Promise.all([
      chargerJson("rules_vannetais_klt.json"),
      chargerJson("lexicon_vannetais_klt.json"),
    ]);
    convertisseur = creerConvertisseur(regles, lexique);
  } catch (err) {
    if (location.protocol === "file:") return;  // l'aide affichée par index.html suffit
    etat.className = "erreur";
    etat.textContent = `Impossible de charger les données de conversion. ${err.message}`;
    return;
  }

  etat.hidden = true;
  $("outil").hidden = false;
  afficherLibelles();
  entree.addEventListener("input", convertir);
  $("inverser").addEventListener("click", inverser);
  for (const bouton of document.querySelectorAll(".exemple")) {
    bouton.addEventListener("click", () => essayerExemple(bouton));
  }
  copier.addEventListener("click", copierResultat);
  $("surligner").addEventListener("change", (e) => sortie.classList.toggle("sans-surlignage", !e.target.checked));
  convertir();
  entree.focus();
}

demarrer();
