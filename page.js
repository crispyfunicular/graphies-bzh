// page.js – interface de la page web : charge les graphies et leurs données,
// propose la graphie source et la graphie cible, convertit pendant la frappe,
// inverse le sens, propose des exemples, copie le résultat et affiche le détail
// des modifications et des variantes dialectales.

import { creerConvertisseur, creerVariantes } from "./convertisseur.js";

const $ = (id) => document.getElementById(id);
const etat = $("etat");
const entree = $("entree");
const sortie = $("sortie");
const copier = $("copier");
const choixSource = $("choix-source");
const choixCible = $("choix-cible");
const remplacer = $("remplacer");

const graphies = new Map();  // id → { id, nom, precision }
const sens = [];             // [{ source, cible, convertisseur, provisoire }]
let graphieCourante = null;  // graphie de la forme courante des variantes dialectales
let source = "vannetais";
let cible = "klt";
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

const trouverSens = (de, vers) => sens.find((s) => s.source === de && s.cible === vers);

/** « Vannetais (Herrieu / Dihunamb) » pour les menus. */
function libelle(id) {
  const { nom, precision } = graphies.get(id);
  return precision ? `${nom} (${precision})` : nom;
}

/** « vannetais », « KLT », « peurunvan aménagé » dans une phrase. */
function nomDansPhrase(id) {
  const { nom } = graphies.get(id);
  return nom === nom.toUpperCase() ? nom : nom[0].toLowerCase() + nom.slice(1);
}

/** Remplit les deux menus (cibles possibles depuis la source) et les réglages qui en dépendent. */
function afficherChoix() {
  const ordre = [...graphies.keys()];
  const sources = ordre.filter((id) => sens.some((s) => s.source === id));
  const cibles = ordre.filter((id) => trouverSens(source, id));
  if (!cibles.includes(cible)) cible = cibles[0];

  choixSource.replaceChildren(...sources.map((id) => new Option(libelle(id), id)));
  choixCible.replaceChildren(...cibles.map((id) => new Option(libelle(id), id)));
  choixSource.value = source;
  choixCible.value = cible;
  entree.placeholder = `Tapez ou collez un texte en ${nomDansPhrase(source)}…`;

  const retour = trouverSens(cible, source);
  $("inverser").disabled = !retour;
  $("inverser").title = retour ? "Inverser le sens" : "Pas de conversion dans l’autre sens pour ces graphies";

  // La forme courante des variantes est écrite dans une graphie : on ne peut la mettre
  // à la place d'une variante que si la conversion part de cette graphie ou y mène.
  const possible = [source, cible].includes(graphieCourante);
  remplacer.disabled = !possible;
  $("case-remplacer").title = possible ? ""
    : `La forme courante est donnée en ${nomDansPhrase(graphieCourante)} : choisissez-le comme source ou comme cible.`;

  $("provisoire").hidden = !trouverSens(source, cible).provisoire;
}

function texteVariante(d) {
  return d.remplace
    ? `Variante dialectale ${d.forme} (${d.aire}), remplacée par la forme courante`
    : `Variante dialectale (${d.aire}) ; forme courante : ${d.courante}`;
}

/** Un morceau du texte converti : texte simple, ou mot mis en évidence. */
function rendreSegment({ texte, resultat }) {
  const modifie = resultat && resultat.forme !== resultat.source;
  const ambigu = resultat && resultat.alternatives.length > 0;
  const dialecte = resultat?.dialecte;
  if (!modifie && !ambigu && !dialecte) return document.createTextNode(texte);
  const classes = [modifie && "modifie", ambigu && "ambigu", dialecte && "dialecte"].filter(Boolean);
  const span = element("span", texte, classes.join(" "));
  span.title = [
    modifie && `${resultat.source} → ${resultat.forme}`,
    ambigu && `Aussi possible : ${resultat.alternatives.join(", ")}`,
    dialecte && texteVariante(dialecte),
  ].filter(Boolean).join("\n");
  return span;
}

/** Même contenu que l'option --trace de correspondance.py, plus les variantes dialectales. */
function rendreDetail(resultats) {
  const vus = new Set();
  const items = [];
  for (const r of resultats) {
    const rien = r.forme === r.source && !r.alternatives.length && !r.trace.length && !r.dialecte;
    if (rien || vus.has(r.source)) continue;
    vus.add(r.source);
    const li = element("li");
    li.append(element("strong", r.source), " → ", element("strong", r.forme));
    if (r.alternatives.length) {
      li.append(" ", element("span", `(aussi possible : ${r.alternatives.join(", ")})`, "alternatives"));
    }
    const lignes = [...(r.dialecte ? [texteVariante(r.dialecte)] : []), ...r.trace];
    if (lignes.length) {
      const ul = element("ul");
      ul.append(...lignes.map((ligne) => element("li", ligne)));
      li.append(ul);
    }
    items.push(li);
  }
  $("liste-modifs").replaceChildren(...items);
  $("nb-modifs").textContent = items.length;
}

function convertir() {
  const { convertisseur } = trouverSens(source, cible);
  const { texte, resultats, segments } = convertisseur.convertir(entree.value, source, {
    remplacerVariantes: remplacer.checked && !remplacer.disabled,
  });
  texteConverti = texte;
  sortie.replaceChildren(...segments.map(rendreSegment));
  rendreDetail(resultats);
}

/** Bouton d'exemple : règle la source, remplit le texte et ouvre le détail des modifications. */
function essayerExemple(bouton) {
  source = bouton.dataset.de;
  entree.value = bouton.querySelector(".texte").textContent;
  afficherChoix();
  convertir();
  $("detail").open = true;
}

function inverser() {
  if (!trouverSens(cible, source)) return;
  [source, cible] = [cible, source];
  entree.value = texteConverti;
  afficherChoix();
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

/** graphies.json, puis les règles et le lexique de chaque paire et les variantes dialectales. */
async function chargerDonnees() {
  const config = await chargerJson("graphies.json");
  for (const g of config.graphies) graphies.set(g.id, g);
  const donneesVariantes = await chargerJson(config.variantes_dialectales);
  const variantes = creerVariantes(donneesVariantes);
  graphieCourante = variantes.graphieCourante;
  const paires = await Promise.all(config.paires.map(async (p) => {
    const [regles, lexique] = await Promise.all([chargerJson(p.regles), chargerJson(p.lexique)]);
    return { p, convertisseur: creerConvertisseur(regles, lexique, {
      graphies: p.graphies, sens: p.sens, variantes, fichierRegles: p.regles,
    }) };
  }));
  for (const { p, convertisseur } of paires) {
    for (const [de, vers] of convertisseur.directions) {
      sens.push({ source: de, cible: vers, convertisseur, provisoire: Boolean(p.provisoire) });
    }
  }
}

async function demarrer() {
  try {
    await chargerDonnees();
  } catch (err) {
    if (location.protocol === "file:") return;  // l'aide affichée par index.html suffit
    etat.className = "erreur";
    etat.textContent = `Impossible de charger les données de conversion. ${err.message}`;
    return;
  }

  etat.hidden = true;
  $("outil").hidden = false;
  afficherChoix();
  entree.addEventListener("input", convertir);
  choixSource.addEventListener("change", () => { source = choixSource.value; afficherChoix(); convertir(); });
  choixCible.addEventListener("change", () => { cible = choixCible.value; afficherChoix(); convertir(); });
  remplacer.addEventListener("change", convertir);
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
