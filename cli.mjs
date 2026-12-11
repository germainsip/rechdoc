#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('./src/parser.js');
require('./src/layout.js');
require('./src/search.js');
require('./src/renderer.js');
require('./src/viewer-styles.js');
require('./src/viewer-ui.js');
const { generateStandaloneHtml } = require('./src/exporter.js');

function printHelp() {
  console.log(`Usage: node cli.mjs <fichier.md> [options]

Options:
  -o, --output <fichier.html>   Fichier HTML autonome de sortie (défaut: <fichier>.html)
  --theme <light|dark>          Thème initial (défaut: light)
  --layout <tree|bilateral>     Disposition initiale (défaut: tree)
  --title <titre>               Titre HTML personnalisé
  -h, --help                    Afficher cette aide
`);
}

const args = process.argv.slice(2);
if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
  printHelp();
  process.exit(args.length === 0 ? 1 : 0);
}

let inputPath = null;
let outputPath = null;
let theme = 'light';
let layoutMode = undefined;
let title = undefined;

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '-o' || arg === '--output') {
    outputPath = args[++i];
  } else if (arg === '--theme') {
    theme = args[++i] === 'dark' ? 'dark' : 'light';
  } else if (arg === '--layout') {
    layoutMode = args[++i] === 'bilateral' ? 'bilateral' : 'tree';
  } else if (arg === '--title') {
    title = args[++i];
  } else if (!arg.startsWith('-') && !inputPath) {
    inputPath = arg;
  } else {
    console.error(`Option inconnue : ${arg}`);
    process.exit(1);
  }
}

if (!inputPath) {
  console.error('Erreur : veuillez fournir un fichier Markdown en entrée.');
  process.exit(1);
}

const resolvedInput = path.resolve(inputPath);
if (!fs.existsSync(resolvedInput)) {
  console.error(`Erreur : fichier introuvable : ${resolvedInput}`);
  process.exit(1);
}

const markdown = fs.readFileSync(resolvedInput, 'utf8');
const html = generateStandaloneHtml(markdown, { theme, layoutMode, title });

const resolvedOutput = outputPath
  ? path.resolve(outputPath)
  : resolvedInput.replace(/\.(md|markdown|txt)$/i, '') + '.html';

fs.writeFileSync(resolvedOutput, html, 'utf8');
console.log(`Carte mentale autonome générée : ${resolvedOutput}`);
