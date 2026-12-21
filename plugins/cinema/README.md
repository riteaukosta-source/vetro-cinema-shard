# Cinéma — shard Vetro

Préréglage image « cinéma » en un clic pour la source affichée.

- Mode image : **Filmmaker Mode** (variante SDR 655360 ou HDR 655361 selon ce que la TV propose)
- Netteté : 0
- Couleur : 25
- Contraste : 45 en SDR, 50 en HDR
- Rétroéclairage : 20 en SDR, 50 en HDR
- LED Clear Motion : off (0)

## Utilisation

1. Affiche la source à régler (ex. HDMI 4), puis ouvre **Vetro Shards → Cinéma**.
2. Appuie sur **Appliquer le préréglage cinéma**.

Les réglages sont enregistrés par la TV par source et par mode d'image, et le HDR a ses propres valeurs :
applique le préréglage sur chaque source et en SDR puis en HDR si besoin. « Lire les réglages » montre les
valeurs courantes.

## Comment ça marche

Le shard appelle en root, via ctx.execute, les mêmes méthodes D-Bus que les réglages TV de Vetro
(org.tizen.tv.avoc.AvOutputControl) : CheckPictureModeByMode, SetPictureMode, SetSharpness,
SetColorStrength, SetContrast, SetBacklight, SetLedClearMotion. Chaque écriture est relue pour vérifier.

Non couvert (pas de méthode D-Bus connue ou non testée par Vetro) : Nuance couleur (Chaud 2), Amélioration
du contraste, Atténuation locale, Détail des ombres, Gamma. À régler dans le menu TV si souhaité.
