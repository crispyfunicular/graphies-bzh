// tests.js – lance les cas de test sur convertisseur.js, le moteur de la page web,
// avec les données de graphies.json, comme la page :
//   - tests_vannetais_klt.json : vannetais ↔ KLT, les mêmes cas que
//     python3 correspondance.py --tests ;
//   - tests_autres_paires.json : les autres paires et les variantes dialectales.
//
// Usage : node tests.js

import { readFileSync } from "node:fs";
import { creerConvertisseur, creerVariantes } from "./convertisseur.js";

const lire = (fichier) => JSON.parse(readFileSync(new URL(fichier, import.meta.url), "utf8"));

const config = lire("graphies.json");
const variantes = creerVariantes(lire(config.variantes_dialectales));
const convertisseurs = config.paires.map((p) => creerConvertisseur(lire(p.regles), lire(p.lexique), {
  graphies: p.graphies, sens: p.sens, variantes, fichierRegles: p.regles,
}));

/** Convertisseur de source vers cible ; sans cible, l'autre graphie de la paire vannetais ↔ KLT. */
function trouver(source, cible) {
  for (const c of convertisseurs) {
    const sens = c.directions.find(([s, k]) => s === source && (cible ? k === cible : c.graphies.includes("klt")));
    if (sens) return { convertisseur: c, cible: sens[1] };
  }
  throw new Error(`Pas de conversion ${source} → ${cible ?? "?"}`);
}

let total = 0;
let echecs = 0;
for (const fichier of ["tests_vannetais_klt.json", "tests_autres_paires.json"]) {
  console.log(`══ ${fichier}`);
  for (const { de, vers, entree, attendu, remplacer = false } of lire(fichier).tests) {
    const { convertisseur, cible } = trouver(de, vers);
    const obtenu = convertisseur.convertir(entree, de, { remplacerVariantes: remplacer }).texte;
    const ok = obtenu === attendu;
    total++;
    if (!ok) echecs++;
    console.log(`${ok ? "OK   " : "ÉCHEC"} ${de.padStart(17)} → ${cible.padEnd(17)}${remplacer ? " (remplacer)" : ""} `
                + `${JSON.stringify(entree)} → ${JSON.stringify(obtenu)}`
                + (ok ? "" : `  (attendu : ${JSON.stringify(attendu)})`));
  }
}
console.log(`\n${total - echecs}/${total} tests réussis.`);
process.exitCode = echecs ? 1 : 0;
