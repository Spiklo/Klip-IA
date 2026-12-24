"""Atelier de Klip-IA : exécuté sur l'appareil par Pyodide. Rien n'est envoyé."""
import numpy as np


def _net(bgr, force):
    """Netteté avec Pillow, sans halo visible."""
    from PIL import Image, ImageFilter
    im = Image.fromarray(bgr).filter(ImageFilter.UnsharpMask(radius=1.6, percent=force, threshold=2))
    return np.asarray(im).copy()


def _rayures(cv2, gris):
    """Repère les rayures claires, fines et longues d'une photo abîmée."""
    fond = cv2.morphologyEx(gris, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    masque = (cv2.subtract(gris, fond) > 40).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(masque, connectivity=8)
    longueur = np.hypot(st[:, 2], st[:, 3])
    garde = (longueur > max(gris.shape) * 0.09) & (st[:, 4] < longueur * 6)
    garde[0] = False
    return cv2.dilate(garde[lab].astype(np.uint8), np.ones((3, 3), np.uint8))


def restaurer(cv2, bgr):
    gris = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    masque = _rayures(cv2, gris)
    if masque.any():
        bgr = cv2.inpaint(bgr, masque, 4, cv2.INPAINT_TELEA)
        gris = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    grain = float(np.median(np.abs(cv2.Laplacian(gris, cv2.CV_32F)))) / 3
    if grain > 0.8:
        h = min(18.0, 2 + grain * 1.5)
        bgr = cv2.fastNlMeansDenoisingColored(bgr, None, h, h, 7, 21)
    bas = np.percentile(bgr, 1, axis=(0, 1))
    haut = np.percentile(bgr, 99, axis=(0, 1))
    etire = (bgr - bas) * 255.0 / np.maximum(haut - bas, 60)
    bgr = np.clip(bgr * 0.4 + etire * 0.6, 0, 255).astype(np.uint8)
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)
    lab[:, :, 0] = cv2.createCLAHE(clipLimit=1.4, tileGridSize=(4, 4)).apply(lab[:, :, 0])
    return _net(cv2.cvtColor(lab, cv2.COLOR_LAB2BGR), 60)


def agrandir(cv2, bgr):
    h, w = bgr.shape[:2]
    z = min(2.0, 2400 / max(h, w))
    grand = cv2.resize(bgr, (round(w * z), round(h * z)), interpolation=cv2.INTER_LANCZOS4)
    return _net(cv2.bilateralFilter(grand, 5, 14, 5), 110)


def crayon(cv2, bgr):
    gris = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    flou = cv2.GaussianBlur(255 - gris, (0, 0), max(bgr.shape) / 90)
    trait = cv2.divide(gris, 255 - flou, scale=250)
    trait = np.clip(255 - (255 - trait.astype(np.float32)) * 1.5, 0, 255).astype(np.uint8)
    return cv2.cvtColor(trait, cv2.COLOR_GRAY2BGR)


def peinture(cv2, bgr):
    x = cv2.stylization(bgr, sigma_s=50, sigma_r=0.4)
    hsv = cv2.cvtColor(x, cv2.COLOR_BGR2HSV)
    hsv[:, :, 1] = cv2.convertScaleAbs(hsv[:, :, 1], alpha=1.25)
    return cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)


def bd(cv2, bgr):
    lisse = bgr
    for _ in range(3):
        lisse = cv2.bilateralFilter(lisse, 7, 40, 7)
    hsv = cv2.cvtColor(cv2.medianBlur(lisse, 7), cv2.COLOR_BGR2HSV)
    hsv[:, :, 2] = np.clip((hsv[:, :, 2] // 42).astype(np.int16) * 42 + 30, 0, 255)
    hsv[:, :, 1] = cv2.convertScaleAbs(hsv[:, :, 1], alpha=1.4)
    gris = cv2.medianBlur(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY), 7)
    trait = cv2.adaptiveThreshold(gris, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 13, 6)
    return cv2.bitwise_and(cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR), cv2.cvtColor(trait, cv2.COLOR_GRAY2BGR))


def deuxtons(cv2, bgr):
    from PIL import Image, ImageOps
    gris = ImageOps.autocontrast(Image.fromarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)), cutoff=1)
    rgb = np.asarray(ImageOps.colorize(gris, "#1b1147", "#ffe9c9", mid="#ff4f7b"))
    return cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)


def neon(cv2, bgr):
    traits = cv2.Canny(cv2.bilateralFilter(bgr, 7, 60, 7), 50, 130)
    traits = cv2.dilate(traits, np.ones((2, 2), np.uint8))
    h, w = traits.shape
    hsv = np.full((h, w, 3), 255, np.uint8)
    hsv[:, :, 0] = (np.linspace(140, 175, h)[:, None] + np.linspace(0, 100, w)[None, :]) % 180
    hsv[:, :, 1] = 190
    vif = cv2.bitwise_and(cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR), cv2.cvtColor(traits, cv2.COLOR_GRAY2BGR))
    halo = cv2.GaussianBlur(vif, (0, 0), max(h, w) / 110)
    return cv2.add(cv2.add(cv2.convertScaleAbs(bgr, alpha=0.13), cv2.convertScaleAbs(halo, alpha=2.2)), vif)


OPS = {f.__name__: f for f in (restaurer, agrandir, crayon, peinture, bd, deuxtons, neon)}


def photo(op, donnees, w, h):
    import cv2
    from pyodide.ffi import to_js
    rgba = np.frombuffer(donnees.to_py(), np.uint8).reshape(h, w, 4)
    alpha = rgba[:, :, 3].copy()
    bgr = cv2.cvtColor(rgba, cv2.COLOR_RGBA2BGR)
    if alpha.min() < 250:  # fond enlevé : les bords ne doivent pas tirer vers le noir
        a = alpha[:, :, None] / 255.0
        bgr = (bgr * a + 235 * (1 - a)).astype(np.uint8)
    res = OPS[op](cv2, bgr)
    H, W = res.shape[:2]
    if (H, W) != (h, w):
        alpha = cv2.resize(alpha, (W, H), interpolation=cv2.INTER_LINEAR)
    sortie = cv2.cvtColor(res, cv2.COLOR_BGR2RGBA)
    sortie[:, :, 3] = alpha
    return to_js([W, H, to_js(sortie.tobytes())])


def gif(donnees, w, h, n, ms):
    """Assemble un GIF avec Pillow : une seule palette pour toutes les images."""
    import io
    from PIL import Image
    from pyodide.ffi import to_js
    vues = np.frombuffer(donnees.to_py(), np.uint8).reshape(n, h, w, 4)[:, :, :, :3]
    choix = vues[np.linspace(0, n - 1, min(n, 8)).astype(int), ::2, ::2]
    palette = Image.fromarray(np.ascontiguousarray(choix.reshape(-1, choix.shape[2], 3))).quantize(128)
    images = [Image.fromarray(np.ascontiguousarray(v)).quantize(palette=palette, dither=Image.Dither.NONE) for v in vues]
    sortie = io.BytesIO()
    images[0].save(sortie, "GIF", save_all=True, append_images=images[1:], duration=ms, loop=0, optimize=False)
    return to_js(sortie.getvalue())


def voix(donnees, sr):
    """Réduit le bruit de fond fréquence par fréquence, puis remonte le volume."""
    from pyodide.ffi import to_js
    from scipy import signal, ndimage
    x = np.frombuffer(donnees.to_py(), np.float32)
    n = len(x)
    x = signal.sosfiltfilt(signal.butter(4, 75, "highpass", fs=sr, output="sos"), x).astype(np.float32)
    _, _, z = signal.stft(x, sr, nperseg=1024, noverlap=768)
    z = z.astype(np.complex64)
    mag = np.abs(z)
    energie = mag.sum(axis=0)
    actives = energie > energie.max() * 1e-4  # ignore le vrai silence numérique
    calmes = actives & (energie <= np.percentile(energie[actives], 15)) if actives.any() else actives
    if calmes.any():
        bruit = mag[:, calmes].mean(axis=1, keepdims=True)
        gain = np.clip(1 - 1.8 * bruit / np.maximum(mag, 1e-9), 0, 1)
        gain = 0.06 + 0.94 * ndimage.uniform_filter(gain, size=(3, 5))
        z *= gain
    _, y = signal.istft(z, sr, nperseg=1024, noverlap=768)
    y = np.resize(y, n) if len(y) < n else y[:n]
    pic = float(np.abs(y).max())
    if pic > 0:
        y = y * min(4.0, 0.92 / pic)
    return to_js(y.astype(np.float32).tobytes())
