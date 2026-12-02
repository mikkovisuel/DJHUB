# DJHUB

Gestion de bibliothèque **Serato DJ Pro** dans le navigateur : parcourir ses morceaux, créer et réorganiser ses caisses (crates), puis renvoyer les changements dans Serato. Cible : hébergement **Cloudflare** et musique sur **Google Drive** (voir [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)).

## Ce qui marche aujourd’hui (phase 1)

- Import du dossier `_Serato_` (bouton ou glisser-déposer) : `database V2`, `Subcrates`, `SmartCrates`.
- Interface façon Serato : arbre des caisses et sous-caisses, table virtualisée (12 000+ morceaux sans ralentir), clés Camelot en couleur, couleurs de pistes, tri par colonne, recherche multi-mots.
- Caisses : créer, sous-caisse, renommer (double-clic), dupliquer, supprimer, déplacer par glisser-déposer.
- Morceaux : glisser une sélection (clic, ⇧ clic, ⌘ clic) sur une caisse, réordonner dans la caisse, retirer (⌫).
- Annuler / rétablir (⌘Z / ⇧⌘Z), sauvegarde automatique dans le navigateur.
- **Exporter vers Serato** : zip avec les dossiers `Subcrates` / `SmartCrates` régénérés et un `LISEZMOI.txt`. Les caisses non modifiées sont réécrites à l’octet près.

## Démarrer

```bash
npm install
```

```bash
npm run dev
```

Puis ouvrir http://localhost:5173 et choisir le dossier `~/Music/_Serato_`.

## Tests

```bash
npm test
```

Pour vérifier la lecture/réécriture sur ta propre bibliothèque (jamais versionnée) :

```bash
SERATO_DIR="$HOME/Music/_Serato_" npm test
```

## Déploiement Cloudflare Pages

- Commande de build : `npm run build`
- Dossier de sortie : `apps/web/dist`

## Structure

```
packages/serato   lecture/écriture des formats Serato (sans dépendance : navigateur, Node, Workers)
apps/web          interface React + Vite
docs/             architecture et feuille de route
```

> ⚠️ Le dépôt est public : ne jamais y ajouter de fichiers `_Serato_` (le `.gitignore` les exclut).
