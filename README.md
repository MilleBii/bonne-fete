# Bonne fête

Souhaiter leur fête et leur anniversaire à ses proches. Pensé pour des personnes âgées : gros caractères, boutons écrits en toutes lettres, une question à la fois.

- L'application Android lit le carnet du téléphone toute seule, à chaque ouverture (une seule question d'Android : « Autoriser »).
- Elle sépare les proches du travail (favoris, groupes, société, adresse e-mail, métier dans le nom) et demande quand elle ne sait pas. En attendant, un contact non trié est affiché : seul le travail est caché. Tout classement se change.
- L'éphéméride montre qui est fêté, et se feuillette jour par jour. Une vue du mois montre tous les jours où il y a quelqu’un à fêter.
- Quand un prénom a plusieurs saints, la date la plus courante est retenue (`tools/dates-usuelles.txt`) et se change dans « Mes contacts ».
- Le téléphone prévient à 9 h les jours de fête ou d'anniversaire (notification et pastille), même application fermée. La liste est recalculée à chaque ouverture.
- Le message est prêt, modifiable, et part par WhatsApp, SMS ou e-mail.

**Vie privée** : les contacts et les choix restent dans le navigateur (`localStorage`). Rien n'est envoyé à un serveur. Sur Android, les choix (proche, travail, saint, anniversaire) sont aussi notés dans le carnet, dans des groupes et des dates nommés « Bonne fête… », pour survivre à une réinstallation ; si le contact est dans un compte Google, Google les synchronise comme le reste du carnet. L'application ne modifie que ces étiquettes (`Etiquettes.java`), et « Tout effacer » les retire. L'application Android n'utilise Internet que dans `MiseAJour.java` : elle lit `version.json` sur GitHub une fois par jour, sans rien envoyer, et propose la nouvelle version. Ses écrans n'ont pas accès au réseau.

## Lancer

```powershell
npm start    # puis http://localhost:8080
npm test
```

Site statique, sans dépendance ni étape de construction. Dans un navigateur, on ajoute ses proches à la main ou par un fichier `.vcf` / `.csv`.

### Application Android

Avec Android Studio (ou le SDK 35 et Java 17) :

```powershell
cd android
.\gradlew.bat installDebug
```

`android/` n'est qu'une enveloppe : elle embarque les mêmes écrans et leur donne les contacts. Pour une version à distribuer : `.\gradlew.bat assembleRelease`, avec `android/cle.properties` et la clé `.jks`, qui ne sont **pas** dans le dépôt. Puis `python tools/publier.py "Ce qui change."`, un commit et un push : les applications installées proposent alors la mise à jour. L'APK est à la racine sous le nom `bonne-fete.apk` : c'est lui que propose la page `installer.html`, servie par GitHub Pages (branche `main`, dossier `/`).

| Fichier | Rôle |
| --- | --- |
| `coeur.js` | Lecture des contacts, prénoms, numéros, dates, message. Sans navigateur, testé. |
| `app.js` | Écrans et choix de l'utilisateur |
| `android/` | Lecture du carnet (`Carnet.java`) et ouverture de WhatsApp, SMS… (`Accueil.java`), notification et pastille (`Rappel.java`) |
| `data/` | Prénoms (Nominis) et références d'évangile (AELF), produits par `tools/construire-donnees.py` |

## À savoir

- **Nominis** : la liste des prénoms, dates et noms de saints vient de nominis.cef.fr ; les notices restent sur leur site, vers lequel chaque prénom renvoie.
- **Évangiles** : les références s'arrêtent au 30 octobre 2027. Au-delà, le message part sans évangile.
- **Play Store** : retirer `MiseAJour.java`, `Paquet.java` et les permissions `INTERNET` et `REQUEST_INSTALL_PACKAGES` (le Store interdit aux applications de se mettre à jour elles-mêmes) ; remplir la déclaration sur l'accès aux contacts et une page de confidentialité.
