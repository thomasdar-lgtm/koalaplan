# Koalaplan

Plans d'architecture 2D vus de dessus, pour Windows et Android.

**Installer** : sur Windows `Koalaplan-Setup-x.y.z.exe`, sur Android `Koalaplan.apk`, dans la [dernière version](https://github.com/thomasdar-lgtm/koalaplan/releases/latest). Les versions suivantes s'installent depuis l'appli.

**Publier une version** : augmenter `version` dans `package.json` et `APP_VERSION` dans `src/app.js`, puis pousser sur `main`. GitHub construit, teste sur Windows et publie.

**Android** : `android/` affiche l'interface de `src/` dans une WebView (copiée à la construction). Tests : `tests/mobile.py` (tactile) et `tests/android.py` (émulateur).
