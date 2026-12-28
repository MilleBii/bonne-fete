"""Prépare une version à distribuer : copie l'APK à la racine et écrit version.json, que lit l'application.

Usage : python tools/publier.py "Ce qui change, en une phrase."   (après gradlew assembleRelease)
Il reste à enregistrer (commit) et à envoyer (push) : c'est l'envoi qui propose la mise à jour à tout le monde.
"""
import hashlib, json, os, shutil, sys
racine = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sortie = os.path.join(racine, 'android/app/build/outputs/apk/release')
e = json.load(open(os.path.join(sortie, 'output-metadata.json'), encoding='utf-8'))['elements'][0]
avant = os.path.join(racine, 'version.json')
if os.path.exists(avant): assert json.load(open(avant, encoding='utf-8'))['code'] < e['versionCode'], "augmenter versionCode dans android/app/build.gradle"
apk = os.path.join(racine, 'bonne-fete.apk')
shutil.copyfile(os.path.join(sortie, e['outputFile']), apk)
v = {'code': e['versionCode'], 'nom': e['versionName'], 'notes': sys.argv[1], 'sha256': hashlib.sha256(open(apk, 'rb').read()).hexdigest()}
json.dump(v, open(avant, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(v)
