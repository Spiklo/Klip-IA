# Klip-IA

Studio gratuit de création de vidéos courtes par IA, financé par les dons.

Site : https://spiklo.github.io/Klip-IA/

## Limites par jour

Chaque demande à une fonction du serveur est comptée (`hit` dans `common.ts`, fonction SQL `klipia_hit`). Si le compteur est en panne, la demande est refusée.

| Fonction | Par membre | Tout le site |
|---|---|---|
| IA (`ai`) | 40 | 500 |
| Recherche web de l'IA (`web`) | 5 | 50 |
| Voix off (`voice`) | 15 | 100 |
| Dictée au micro (`ecoute`) | 30 | 200 |
| Recherche de médias (`media`) | 1000 | 3000 |
| Partage (`partage`) | 10 | 200 |
| Signalement (`signal`) | 10 | 1000 |
| Inscription (`signup`, par adresse IP) | 5 | 1000 |

La dictée refuse aussi les enregistrements de plus de 5 Mo.

La limite par membre peut aussi se régler sans redéployer, dans la table `klipia_cfg`, clé `limite_<fonction>` (ex. `limite_media` = 1000) : elle remplace alors le nombre écrit dans le code. Le total du site ne change pas.

Pour changer une limite dans le code : modifier les nombres de l'appel `hit(...)` dans la fonction concernée, reporter le total dans `CAPS` de `klipia-veille`, puis redéployer ces fonctions sur Supabase.

## Création d'une vidéo

1. **Décrire** : une seule zone de texte, les photos du client, la voix, la durée et le format.
2. **L'IA crée** : elle écrit les scènes, chacune devient un ou plusieurs plans filmés, les photos du client sont réparties entre eux. Les plans sont calés sur la voix, puis sur les temps de la musique.
3. **Modifier et enregistrer** : en écrivant la demande, en un geste (style, images, voix, musique, textes) ou dans le montage plein écran.

**Choix des images** : chaque recherche porte une seule idée (le sujet ou le lieu), en anglais, envoyée sans retraduction. Un média dont la description ne contient pas le sujet principal est refusé (`pertinence` et `mediaPour` dans `index.html`). Si rien ne convient, la page essaie les autres recherches de la même vidéo. Les couleurs des photos du client ne sont pas modifiées par le style.

**Fidélité à la demande** : l'IA note pour chaque scène les mots de la demande qu'elle montre, puis une seconde lecture (`trier`) choisit les vidéos trouvées et peut toutes les refuser. Une création compte donc pour deux demandes d'IA. Un plan introuvable garde son texte sur un carton et le client est prévenu. La durée écrite dans la demande passe avant le bouton. La NASA ne sert que pour l'espace et la Terre.

**Mises en page** (`paintMise`) : fiche produit dans une arche, mur de photos, carton titre, fin de marque, style « Affiche » avec étiquettes penchées (Shrikhand, Josefin Sans) et palette choisie par l'IA.

**Outils photo** (sur l'appareil, aucune photo envoyée) : enlever le fond, poser le sujet devant un décor filmé, améliorer la lumière et la netteté. Le détourage utilise `modeles/u2netp.onnx` (U²-Net, licence Apache 2.0, copié depuis le projet rembg) et onnxruntime-web 1.31.1 (licence MIT, chargé depuis jsDelivr avec contrôle d'intégrité, au premier usage seulement).

**Écritures, fonds et sons** : 17 polices Google Fonts (licences libres, chargées au choix), 12 fonds animés dessinés par la page, stickers Streamline demandés à Iconify (CC BY 4.0, crédit affiché). « Retirer la voix de la chanson » (musique stéréo, licences sans clause ND) et « Nettoyer la voix » se font sur l'appareil.

**Ateliers (`outils/`)** : des outils complets, chargés à la première utilisation et exécutés sur l'appareil, sans envoi.
- `atelier.mjs` et `atelier.py` : Python 3.14 par Pyodide 314.0.8 (MPL-2.0), avec NumPy, Pillow, OpenCV et SciPy. Restaurer, agrandir, cinq styles de photo, voix nettoyée. Environ 30 Mo.
- `ffmpeg.mjs` : `@ffmpeg/core` 0.13.0 (GPL-2.0-or-later). MP4, vidéo légère, MP3 après l'enregistrement. Environ 35 Mo. Safari bloque plusieurs minutes et prend près de 4 Go en préparant la partie vidéo de FFmpeg (mesuré avec WebKitGTK) : la vidéo légère y passe par l'enregistreur du navigateur. Le GIF est fait par Pillow partout.
- Les sous-titres sortent aussi en SRT, pour CapCut sur ordinateur, Premiere et DaVinci Resolve. Cairo n'est pas ajouté : le canvas de la page fait le même travail.
- `visage.mjs` : MediaPipe Tasks Vision 1.5.0 de Google (Apache-2.0) et ses modèles `modeles/face_landmarker.task` et `modeles/selfie_segmenter.tflite`. Trois fonds et cinq filtres de visage, sur les photos et les vidéos. Environ 18 Mo. Canvas de la page obligatoire : WebGL peut manquer dans un canvas hors écran sous Safari.
- `ecoute.mjs` : Whisper tiny d'OpenAI (Apache-2.0) par transformers.js 4.3.2. Il écrit les sous-titres depuis la voix, 3 minutes au plus, avec des fautes à relire. Environ 65 Mo. Utiliser le moteur ONNX simple : la version `asyncify` bloque Safari.
- Animation LottieFiles importée (`.json`, `.lottie`) : les expressions sont retirées avant lecture ; elle n'est pas gardée après fermeture.

**Services étudiés, non branchés** (décembre 2026) : Banuba Video Editor (pas de version web, devis), IMG.LY CE.SDK (web, licence sur devis, filigrane sans licence, essai réservé à un environnement de test), Tenor (API arrêtée), Audius (la plupart des titres sont tous droits réservés), Storyblocks, Shutterstock, Epidemic Sound et Artlist (contrat), Unsplash et GIPHY (clé à créer).

**Polices** : Google Fonts, cinq polices Fontshare, et import d'un fichier ZIP, TTF, OTF ou WOFF (DaFont). La police importée reste sur l'appareil et n'est pas gardée après fermeture.

**Création payante (`klipia-studio`), fermée par défaut** : Kling, Veo, Seedance, Luma, Pika, Hailuo, images et ElevenLabs par fal.ai. Deux conditions pour l'ouvrir : le secret Supabase `FAL_KEY`, et l'identifiant du compte dans la table `klipia_cfg`, ligne `studio_membres` (séparés par des virgules, lisible par le serveur seulement). Pour fermer : vider cette ligne. Le prix est montré, puis accepté, avant chaque lancement. Limites par jour : 6 plans filmés, 20 images, 5 musiques, 10 voix.

**Lecture des photos (`klipia-ai`)** : douze photos au plus par création, réduites sur l'appareil et réunies en quatre images au plus, envoyées à Claude Haiku 5.5 pour lire marque, référence, matière et couleurs. Avant un plan « Scène filmée par l'IA » payant, une lecture de plus vérifie que l'image choisie montre un sujet entier ; un logo, une étiquette ou un sujet coupé bloque le paiement. Rien n'est enregistré ni écrit dans les journaux. Le client peut décocher la case. Limites par jour : 15 lectures par compte, 150 pour tout le site. Coût calculé : environ 0,003 $ par vidéo.

**Trafic Supabase** : 5 Go gratuits par mois pour toute l'organisation. L'appareil télécharge d'abord à la source ; si le site refuse, `klipia-media` relaie une version légère, dans la limite de 500 Mo par jour et 4 Go sur 30 jours (`klipia_relais`).

**Scène filmée par l'IA** (tous les métiers : plat, produit, lieu, véhicule, coiffure, vêtement porté) : la photo du client sert de référence à MiniMax H3 (`minimax/h3/reference-to-video`, 0,06 $ la seconde en 768P). Le total est accepté avant de payer ; les plans payés restent récupérables 7 jours.

**Barre de lecture** : le petit cercle se glisse pour avancer ou reculer ; un toucher sur la barre et les flèches du clavier marchent aussi.

**Lieu réel** : si la demande nomme une ville ou un pays, une image n'est gardée que si son titre ou ses étiquettes nomment ce lieu. S'il en manque, l'application montre d'autres passages des vidéos sûres et le dit, sans jamais montrer un autre endroit. « 0 image fixe » écarte les photos.

**Bibliothèque** : on coche jusqu'à 20 vidéos, photos ou images, avant la création (« Choisir dans la bibliothèque ») ou dans le montage (ajouter des scènes, ou remplacer celles en place).

**iPhone qui s'éteint** : l'écran reste allumé pendant la création (Wake Lock) ; une demande à l'IA ou à la voix coupée par l'écran éteint repart une fois au retour (`tenace`, test `ecran`).

**Demandes ratées** : si l'IA ou la voix ne livre rien, la demande est rendue au compteur du jour (`klipia_rendre`), 10 fois par jour au plus quand l'échec a quand même coûté.

**Exporter** : la vidéo finie s'ouvre dans la feuille de partage de l'appareil (Photos ou Fichiers), sinon elle est téléchargée.

## À prévoir avant le 6 janvier 2027

OpenAI arrête ce jour-là les modèles de voix utilisés par `klipia-voice` (`gpt-4o-mini-tts` et `tts-1`). Le remplaçant annoncé, `gpt-realtime-2.1-mini`, passe par une autre interface et coûte plus cher.

Tests ajoutés : `parcours`, `lieu`, `produits`, `biblio`, `ecriture`, `consigne` (dossier `tests/`).

« Aucun » : chaque étape de la création (images, voix, musique, effets, transitions, textes) peut être retirée avant ou pendant la création, ou en l'écrivant dans la demande ; rien ne la remplace. L'étape « Trouver des effets » cherche des effets filmés sur fond noir (bibliothèque, sans demande d'IA en plus). Dans le montage, la bande reste visible avec un panneau ouvert : poignées, couper, enlever avant ou après.

Tests : `node --experimental-strip-types --test supabase/tests/*.test.mjs` et `node tests/sujet.test.cjs`, `node tests/affichage.test.cjs`, `node tests/photos.test.cjs`, `node tests/montage.test.cjs`, `node tests/etapes.test.cjs`, `node tests/web.test.cjs`, `node tests/fidelite.test.cjs`, `node tests/outils.test.cjs`, `node tests/sons.test.cjs`, `node tests/ateliers.test.cjs`, `node tests/studio.test.cjs`, `node tests/mannequins.test.cjs`, `node tests/trafic.test.cjs`, `node tests/consigne.test.cjs`, `node tests/categories.test.cjs`, `PHOTO=portrait.jpg node tests/visage.test.cjs` (Playwright requis)

## Collections du web

Chargées à la demande depuis l'appareil, rien n'est copié ni payant. Si l'une ne répond pas, la vidéo reste utilisable (test `tests/web.test.cjs`).

| Ressource | Collection | Licence |
|---|---|---|
| 500 transitions | GL Transitions (jsDelivr) | MIT (deux en BSD) |
| 41 filtres | Instagram.css (jsDelivr) | MIT |
| 117 stickers animés | Google Noto Animated Emoji, lus par lottie-web | CC BY 4.0 (crédit affiché), MIT |
| Recherche de stickers | Iconify, 9 collections choisies dans `klipia-media` | MIT, Apache 2.0, CC BY 4.0 (crédit affiché) |
| Logos et icônes | Iconify : Logos, Font Awesome 7, Icons8, Streamline | CC0, CC BY 4.0 (crédit affiché), MIT |
| Vidéos | Wikimedia Commons, en plus de Pixabay et de la NASA | domaine public, CC0, CC BY (crédit affiché) |
| Effets animés | animations Pixabay, posées par-dessus l'image (le noir devient transparent) | licence Pixabay |
