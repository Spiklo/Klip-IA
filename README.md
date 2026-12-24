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

## À prévoir avant le 6 janvier 2027

OpenAI arrête ce jour-là les modèles de voix utilisés par `klipia-voice` (`gpt-4o-mini-tts` et `tts-1`). Le remplaçant annoncé, `gpt-realtime-2.1-mini`, passe par une autre interface et coûte plus cher.

Tests : `node --experimental-strip-types --test supabase/tests/*.test.mjs` et `node tests/sujet.test.cjs`, `node tests/affichage.test.cjs`, `node tests/photos.test.cjs`, `node tests/montage.test.cjs` (Playwright requis)
