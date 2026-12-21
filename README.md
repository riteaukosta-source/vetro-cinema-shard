# vetro-cinema-shard

Shard Vetro « Cinéma » : préréglage image cinéma en un clic pour TV Samsung Tizen (v1.0.1).

## Installation

1. Télécharger [cinema-1.0.1.vplugin](https://github.com/riteaukosta-source/vetro-cinema-shard/blob/main/dist/cinema-1.0.1.vplugin) (bouton **Download** sur la page du fichier, ou *Raw* puis enregistrer sous).
2. Ouvrir **Vetro Shards → Install from a file**, choisir le fichier, puis activer le shard.
3. Afficher la source à régler (ex. HDMI 4), ouvrir l'onglet **Cinéma**, appuyer sur **Appliquer le préréglage cinéma**.

## Ce que fait le préréglage

- Mode image : **Filmmaker Mode** (SDR 655360 ou HDR 655361, selon ce que la TV propose)
- Netteté 0 · Couleur 25 · Contraste 45 (50 en HDR) · Rétroéclairage 20 (50 en HDR) · LED Clear Motion off (0)

Chaque écriture est relue. Les réglages sont enregistrés par source et par mode d'image ; le HDR a ses propres valeurs.
Non couvert (pas de méthode D-Bus connue ou testée par Vetro) : Nuance couleur Chaud 2, Amélioration du contraste, Atténuation locale, Détail des ombres, Gamma — à régler dans le menu TV si souhaité.

## Journal

- 1.0.1 : correction de la lecture des réglages (les valeurs affichées étaient à 0) ; le passage en Filmmaker est tenté même si le contrôle dit non, avec diagnostic en cas d'échec.
- 1.0.0 : première version.

Source : [plugins/cinema/](plugins/cinema/).
