# Bonne fête

Souhaiter leur fête à ses proches, avec un éphéméride. Pensé pour des personnes âgées : gros caractères, boutons écrits en toutes lettres, une question à la fois.

- On ajoute un proche avec son prénom et son numéro (ou on choisit dans le téléphone, avec Chrome sur Android, une fois l'app hébergée). Un fichier `.vcf` ou `.csv` marche aussi.
- L'éphéméride montre qui est fêté, et se feuillette jour par jour.
- Le message est prêt, modifiable, et part par WhatsApp, SMS ou e-mail.

**Vie privée** : les contacts et les choix restent dans le navigateur (`localStorage`). Rien n'est envoyé à un serveur.

## Lancer

```powershell
npm start    # puis http://localhost:8080
npm test
```

Site statique, sans dépendance ni étape de construction.

| Fichier | Rôle |
| --- | --- |
| `coeur.js` | Lecture des contacts, prénoms, numéros, dates, message. Sans navigateur, testé. |
| `app.js` | Écrans et choix de l'utilisateur |
| `data/` | Prénoms (Nominis) et références d'évangile (AELF), produits par `tools/construire-donnees.py` |

## Avant une ouverture au public

- **Nominis** : `data/prenoms.json` recopie leur calendrier. Demander l'accord du CEF, ou passer à leur API avec un cache. Le lien de retour vers nominis.cef.fr est obligatoire dans tous les cas.
- **Évangiles** : les références s'arrêtent au 30 octobre 2027. Au-delà, le message part sans évangile.
- Pas encore de rappel automatique le jour d'une fête.

Origine : étude et spec de l'issue `MilleBii/bible4me#253`.
