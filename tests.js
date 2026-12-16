// tests.js — lance les cas de tests_vannetais_klt.json sur convertisseur.js,
// le moteur de la page web (les mêmes cas que python3 correspondance.py --tests).
//
// Usage : node tests.js

import { readFileSync } from "node:fs";
import { autreGraphie, creerConvertisseur } from "./convertisseur.js";

const lire = (fichier) => JSON.parse(readFileSync(new URL(fichier, import.meta.url), "utf8"));

const convertisseur = creerConvertisseur(lire("rules_vannetais_klt.json"), lire("lexicon_vannetais_klt.json"));
const { tests } = lire("tests_vannetais_klt.json");

let echecs = 0;
for (const { de, entree, attendu } of tests) {
  const obtenu = convertisseur.convertir(entree, de).texte;
  const ok = obtenu === attendu;
  if (!ok) echecs++;
  console.log(`${ok ? "OK   " : "ÉCHEC"} ${de.padStart(9)} → ${autreGraphie(de).padEnd(9)} `
              + `${JSON.stringify(entree)} → ${JSON.stringify(obtenu)}`
              + (ok ? "" : `  (attendu : ${JSON.stringify(attendu)})`));
}
console.log(`\n${tests.length - echecs}/${tests.length} tests réussis.`);
process.exitCode = echecs ? 1 : 0;
