---
title: Documentation Produit & Recherche
markmap:
  colorFreezeLevel: 2
  maxWidth: 280
---

# Plateforme RechDoc #v1

## Fonctionnalités Clés #core
- Édition en temps réel
  - Syntaxe **Markmap** complète (`#`, `-`, `*`, `1.`)
  - Édition directe sur la carte *(double-clic ou `F2`)*
  - Cases à cocher interactives
    - [x] Export HTML autonome
    - [x] Moteur de recherche sans serveur
    - [ ] Synchronisation cloud optionnelle
- Moteur de recherche intégré #recherche
  - Insensible aux accents (`etat` trouve `État`)
  - Recherche dans les branches repliées
  - Mode **Filtrer** pour isoler les résultats
  - Navigation clavier (`Entrée` / `Shift+Entrée`)
- Visualisation dynamique
  - Disposition **Arbre** ou **Bilatérale**
  - Zoom fluide et centrage automatique
  - Thème clair & sombre

## Architecture Technique #tech <!-- markmap: fold -->
### Parseur & AST
- Frontmatter YAML (`title`, `markmap`)
- Hiérarchie titres + listes imbriquées
- Suivi exact des numéros de lignes
- Directive `<!-- markmap: fold -->`
### Rendu SVG
- Courbes de Bézier adaptatives
- Mesure précise des nœuds multi-lignes
- Blocs de code intégrés
  ```js
  const results = searchMindMap(ast.root, "recherche");
  ```
### Export Autonome
- Fichier `.html` unique 100% hors-ligne
- Source Markdown embarquée pour ré-édition
- Export `.md` et `.svg` inclus

## Raccourcis Utiles #productivité
- Dans l'éditeur
  - `Tab` / `Shift+Tab` pour indenter
  - `Ctrl/Cmd + Z` pour annuler
- Sur la carte
  - `F2` ou `Double-clic` pour renommer
  - `Tab` pour ajouter un enfant
  - `Entrée` pour ajouter un frère
  - `Espace` pour replier/déplier
  - `/` ou `Ctrl/Cmd + F` pour rechercher
