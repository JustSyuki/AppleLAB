# AppleLAB 1.0

Plugin (extension CEP) pour After Effects 2022 et plus : easing, animations de texte, transitions,
liquid glass, styles, shakes et expressions. Tout ce qui est appliqué utilise des éléments **100 % natifs**
(images clés, animateurs de texte, effets, calques de forme, expressions). Le projet s'ouvre donc
chez n'importe qui, même sans AppleLAB installé.

## Installation (macOS)

1. Autoriser les extensions non signées (une seule fois) :
   ```
   defaults write com.adobe.CSXS.11 PlayerDebugMode 1
   defaults write com.adobe.CSXS.12 PlayerDebugMode 1
   ```
2. Lier le dossier dans les extensions Adobe (à lancer depuis le dossier AppleLAB) :
   ```
   mkdir -p ~/Library/Application\ Support/Adobe/CEP/extensions
   ln -s "$PWD" ~/Library/Application\ Support/Adobe/CEP/extensions/AppleLAB
   ```
3. Relancer After Effects, puis : Fenêtre › Extensions › AppleLAB.

Débogage : http://localhost:8100 dans Chrome quand le panneau est ouvert.
Aperçu hors AE : ouvrir `index.html` dans un navigateur Chromium (mode démo ; la réfraction
réelle du verre utilise `backdrop-filter: url()`, propre à Chromium, comme le panneau CEP).

## Sections (dock flottant, touches 1 à 8)

| # | Section | Ce que fait « Appliquer » |
|---|---------|---------------------------|
| 1 | Easing | Éditeur de courbe Bézier (poignées, saisie, ressorts). Convertit la courbe en vitesse/influence AE sur les clés sélectionnées (ou toutes les clés du calque). « Lire la clé » récupère la courbe d'une clé existante. Ressorts : expression. |
| 2 | Texte | 18 presets. Crée un animateur natif « AppleLAB In/Out » avec sélecteur d'expression : l'easing est exact et l'animation reste éditable. Entrée, sortie ou les deux, vitesse, décalage entre calques. |
| 3 | Transitions | 15 presets en vraies images clés easées (position, échelle, rotation, flou, balayage, 3D). Direction, durée, entrée/sortie, cascade. |
| 4 | Liquid Glass | Crée un rig de verre (ombre, corps réfractant, teinte, reflets) piloté par le nul « AppleLAB Glass » : tous les réglages sont animables. Option « Envelopper » pour placer le verre derrière un texte. |
| 5 | Styles | 11 looks en effets natifs (ombres, glow, néon, dégradé, chrome…). |
| 6 | Shakes | 9 presets d'expressions pilotées par curseurs, sur les calques ou un calque d'effets. |
| 7 | Expressions | 14 expressions réglables (ressort, rebond, loop, compteur, machine à écrire…), appliquées sur la bonne propriété ou copiées. |
| 8 | Réglages | 6 thèmes, densité et flou du verre, réfraction, reflets, loupe du dock, nettoyage des calques. |

Chaque action est une seule étape d'annulation (⌘Z).

## Structure

- `index.html` · `css/applelab.css` : interface en verre liquide
- `js/data.js` : catalogue de presets et moteur de courbes (partagé par l'aperçu et AE)
- `js/app.js` : application, aperçus 60 fps, reflets dynamiques, réfraction, pont After Effects
- `jsx/host.jsx` : moteur ExtendScript (namespace `ALAB`)

## Raccourcis

1–8 : sections · ← → : section précédente/suivante · ⌘ + Entrée : appliquer · Espace : lecture/pause
/ : rechercher · Maj + glisser : réglage fin · Double-clic : valeur par défaut · Alt + molette : pas à pas
