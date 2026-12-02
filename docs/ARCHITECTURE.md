# DJHUB — architecture

Objectif : gérer la bibliothèque Serato DJ Pro (caisses, sous-caisses, ordre des morceaux) depuis une application web hébergée sur Cloudflare, avec la musique stockée et synchronisée sur Google Drive.

## 1. Contraintes imposées par Serato

| Contrainte | Conséquence pour DJHUB |
| --- | --- |
| Serato lit sa bibliothèque **en local** dans `~/Music/_Serato_` (`database V2`, `Subcrates/*.crate`, `SmartCrates/*.scrate`). | Une app web ne peut pas écrire directement dans ce dossier : il faut un **petit agent sur le Mac** pour appliquer les changements. |
| Serato garde ses caisses en mémoire et **les réécrit en quittant**. | Les modifications ne s’appliquent que **quand Serato est fermé**, avec une sauvegarde de `_Serato_` avant chaque écriture. |
| Les chemins sont relatifs à la racine du disque (`Users/mikko/Music/…`) et mélangent deux formes Unicode (NFC/NFD, ~900 chemins accentués). | Comparaison par clé normalisée, mais la chaîne d’origine est toujours réécrite telle quelle (`packages/serato/src/paths.ts`). |
| Les sous-caisses sont encodées dans le nom de fichier (`PARENT%%ENFANT.crate`). | Renommer ou déplacer une caisse = renommer des fichiers, enfants compris. |
| Les caisses intelligentes contiennent des règles (`genre est « _BOOTY PATROL »`) et un cache des morceaux. | Phase 1 : lecture seule des règles ; renommage/déplacement possibles. |

## 2. Architecture cible

```
            ┌──────────────────────────── Mac (studio) ────────────────────────────┐
            │  Serato DJ Pro ⇄ ~/Music/_Serato_      ~/Music/… (fichiers audio)    │
            │                        ▲   │                      │                  │
            │        applique les    │   │ instantané           │ synchronisation  │
            │        changements     │   ▼ (database, caisses)  ▼                  │
            │                 ┌──────────────┐          Google Drive pour ordinateur│
            │                 │ Agent DJHUB  │                                      │
            │                 └──────┬───────┘                                      │
            └────────────────────────┼──────────────────────────────────────────────┘
                                     │ HTTPS (jeton d’appareil)
            ┌────────────────────────▼──────────── Cloudflare ─────────────────────┐
            │  Pages : interface web (apps/web)                                    │
            │  Worker : API (/api/library, /api/changes, /api/stream/:id)          │
            │  D1 : index des morceaux, caisses, file de changements, historique   │
            └────────────────────────┬─────────────────────────────────────────────┘
                                     │ API Google Drive (OAuth)
                              ┌──────▼───────┐
                              │ Google Drive │  musique + copie de _Serato_
                              └──────────────┘
```

### Flux

1. **Bibliothèque → cloud.** L’agent surveille `_Serato_`. Quand `database V2` ou une caisse change, il envoie un instantané au Worker, qui le décode avec `@djhub/serato` (aucune dépendance, compatible Workers) et met D1 à jour. Un morceau ajouté puis analysé dans Serato apparaît ainsi dans l’app.
2. **Cloud → Serato.** Les actions de l’interface (créer, renommer, déplacer, ajouter/retirer/réordonner des morceaux) deviennent des opérations dans D1. L’agent les récupère ; si Serato est fermé, il sauvegarde `_Serato_`, écrit les fichiers `.crate`, puis confirme. Si Serato est ouvert, il attend et affiche une notification.
3. **Musique.** Google Drive pour ordinateur synchronise les dossiers de musique. Le Worker indexe Drive pour faire correspondre chaque chemin Serato à un fichier Drive : pré-écoute dans le navigateur (lecture en streaming par plages) et rapport « morceaux non sauvegardés ».
4. **Sécurité.** Un seul utilisateur : connexion Google limitée à ton adresse, jeton d’appareil pour l’agent, aucun secret dans le dépôt (il est public).

## 3. Phases

| Phase | Contenu | État |
| --- | --- | --- |
| 1 | Librairie de formats Serato (lecture/écriture à l’octet près) + interface web locale (import du dossier `_Serato_`, caisses, glisser-déposer, annuler, export zip). | ✅ fait |
| 2 | Worker Cloudflare + D1 + connexion Google, déploiement sur Pages. La bibliothèque est accessible depuis n’importe quel navigateur. | à faire |
| 3 | Agent macOS (Node, lancé par `launchd`) : envoi des instantanés, application automatique des changements Serato fermé, sauvegardes. | à faire |
| 4 | Google Drive : index des fichiers, pré-écoute, rapport de santé (fichiers manquants, hors des dossiers synchronisés). | à faire |
| + | Édition des règles des caisses intelligentes, métadonnées (genre, commentaire…), historique des sets. | idées |

## 4. Ce que dit la bibliothèque actuelle

Analyse du `database V2` fourni :

- **12 622 morceaux**, environ **110 Go** et 723 heures de musique (98 % en MP3, plus 205 vidéos, 17 WAV, 1 AIFF).
- 140 genres, souvent utilisés comme « tags » de caisses intelligentes (`_BOOTY PATROL`, `_FR RAP`…).
- Emplacements : `Music/_DJ MIKKO MUSIQUE` (8 336), `Music/MIKKO 2025` (2 760), `Music/MIKKO_2026` (780)… mais **environ 730 morceaux sont dans `Downloads`, `Documents` ou `Desktop`**. Il faudra les regrouper dans un dossier synchronisé (avec l’outil « Relocate » de Serato) pour qu’ils soient sauvegardés.
- 3 fichiers marqués manquants, 6 signalés corrompus par Serato.
- Volume : ~110 Go dépasse les 15 Go gratuits de Google Drive (offre Google One de 200 Go minimum).

## 5. Format des fichiers (référence rapide)

Blocs `[tag 4 octets][longueur uint32 big-endian][données]`, texte en UTF-16BE. Type selon la première lettre du tag : `b` booléen, `u` uint32, `t`/`p` texte/chemin, `o`/`r` blocs imbriqués.

- `database V2` : `vrsn` puis un `otrk` par morceau (`pfil` chemin, `tsng` titre, `tart` artiste, `tbpm`, `tkey`, `tgen`, `utpc` lectures, `ulbl` couleur, `bmis` manquant…).
- `.crate` : `vrsn`, `osrt` (tri), `ovct` (colonnes), puis `otrk { ptrk }` dans l’ordre de la caisse.
- `.scrate` : idem + `rart` (toutes les règles), `rlut` (mise à jour auto), `rurt { trft condition, urkt champ, trpt valeur }`.

Les tests vérifient la réécriture à l’octet près sur la vraie base (`SERATO_DIR=… npm test`).
