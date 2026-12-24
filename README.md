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
| Recherche de médias (`media`) | 300 | 3000 |
| Partage (`partage`) | 10 | 200 |
| Signalement (`signal`) | 10 | 1000 |
| Inscription (`signup`, par adresse IP) | 5 | 1000 |

La dictée refuse aussi les enregistrements de plus de 5 Mo.

Pour changer une limite : modifier les nombres de l'appel `hit(...)` dans la fonction concernée, reporter le total dans `CAPS` de `klipia-veille`, puis redéployer ces fonctions sur Supabase.

## Création d'une vidéo

1. **Décrire** : une seule zone de texte, les photos du client, la voix, la durée et le format.
2. **L'IA crée** : elle écrit les scènes, chacune devient un ou plusieurs plans filmés, les photos du client sont réparties entre eux. Les plans sont calés sur la voix, puis sur les temps de la musique.
3. **Modifier et enregistrer** : en écrivant la demande, en un geste (style, images, voix, musique, textes) ou dans le montage plein écran.

**Choix des images** : chaque recherche porte une seule idée (le sujet ou le lieu), en anglais, envoyée sans retraduction. Un média dont la description ne contient pas le sujet principal est refusé (`pertinence` et `mediaPour` dans `index.html`). Si rien ne convient, la page essaie les autres recherches de la même vidéo. Les couleurs des photos du client ne sont pas modifiées par le style.

**Outils photo** (sur l'appareil, aucune photo envoyée) : enlever le fond, poser le sujet devant un décor filmé, améliorer la lumière et la netteté. Le détourage utilise `modeles/u2netp.onnx` (U²-Net, licence Apache 2.0, copié depuis le projet rembg) et onnxruntime-web 1.31.1 (licence MIT, chargé depuis jsDelivr avec contrôle d'intégrité, au premier usage seulement).

**Écritures, fonds et sons** : 17 polices Google Fonts (licences libres, chargées au choix), 12 fonds animés dessinés par la page, stickers Streamline demandés à Iconify (CC BY 4.0, crédit affiché). « Retirer la voix de la chanson » (musique stéréo, licences sans clause ND) et « Nettoyer la voix » se font sur l'appareil.

**Barre de lecture** : le petit cercle se glisse pour avancer ou reculer ; un toucher sur la barre et les flèches du clavier marchent aussi.

## À prévoir avant le 6 janvier 2027

OpenAI arrête ce jour-là les modèles de voix utilisés par `klipia-voice` (`gpt-4o-mini-tts` et `tts-1`). Le remplaçant annoncé, `gpt-realtime-2.1-mini`, passe par une autre interface et coûte plus cher.

Tests : `node --experimental-strip-types --test supabase/tests/*.test.mjs` et `node tests/sujet.test.cjs`, `node tests/affichage.test.cjs`, `node tests/photos.test.cjs`, `node tests/montage.test.cjs`, `node tests/web.test.cjs`, `node tests/fidelite.test.cjs`, `node tests/outils.test.cjs`, `node tests/sons.test.cjs` (Playwright requis)

## Collections du web

Chargées à la demande depuis l'appareil, rien n'est copié ni payant. Si l'une ne répond pas, la vidéo reste utilisable (test `tests/web.test.cjs`).

| Ressource | Collection | Licence |
|---|---|---|
| 500 transitions | GL Transitions (jsDelivr) | MIT (deux en BSD) |
| 41 filtres | Instagram.css (jsDelivr) | MIT |
| 117 stickers animés | Google Noto Animated Emoji, lus par lottie-web | CC BY 4.0 (crédit affiché), MIT |
| Recherche de stickers | Iconify, 9 collections choisies dans `klipia-media` | MIT, Apache 2.0, CC BY 4.0 (crédit affiché) |
| Vidéos | Wikimedia Commons, en plus de Pixabay et de la NASA | domaine public, CC0, CC BY (crédit affiché) |
| Effets animés | animations Pixabay, posées par-dessus l'image (le noir devient transparent) | licence Pixabay |
