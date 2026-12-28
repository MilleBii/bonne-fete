"""Construit data/prenoms.json et data/evangiles.json.

Usage : python tools/construire-donnees.py <dossier-des-réponses>
Le dossier contient nMM-JJ.json (nominis.cef.fr/json/nominis.php?jour=&mois=&annee=)
et aAAAA-MM-JJ.json (api.aelf.org/v1/messes/AAAA-MM-JJ/france).
"""
import glob, json, os, re, sys, unicodedata

def cle(s):
    s = unicodedata.normalize('NFD', s.replace('œ', 'oe').replace('Œ', 'oe').replace('æ', 'ae'))
    s = ''.join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r"[\s'’.\-]+", '-', s).strip('-')

def nom_du_saint(prenom, saints):
    # D'abord le saint dont le nom porte ce prénom ; à défaut, rien.
    for groupe in saints.values():
        if not isinstance(groupe, dict): continue
        for s in groupe.values():
            v = s.get('valeur') if isinstance(s, dict) else ''
            if v and f'-{cle(prenom)}-' in f'-{cle(v)}-': return v
    return ''

src = sys.argv[1]
dest = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
maj, der, jours = {}, {}, {}
for f in sorted(glob.glob(os.path.join(src, 'n*.json'))):
    j = os.path.basename(f)[1:6]
    r = json.load(open(f, encoding='utf-8'))['response']
    p = r.get('prenoms') or {}
    m = p.get('majeurs') or {}
    noms = list(m)
    jours[j] = noms
    for n in noms:
        maj.setdefault(cle(n), {})[j] = nom_du_saint(n, r.get('saints') or {})
    for n in (p.get('derives') or {}):
        der.setdefault(cle(n), set()).add(j)
# Variantes (Monica, Théo, Hugo…) : celles à plusieurs dates sont gardées aussi,
# mais l'app ne les propose qu'une fois la date choisie dans « Mes contacts ».
seuls = {k: sorted(v) for k, v in der.items() if k not in maj}
json.dump({'source': 'https://nominis.cef.fr', 'majeurs': maj, 'variantes': seuls, 'jours': jours},
          open(os.path.join(dest, 'prenoms.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
ev = {}
for f in sorted(glob.glob(os.path.join(src, 'a*.json'))):
    d = json.load(open(f, encoding='utf-8'))
    for messe in reversed(d.get('messes') or []):
        for l in messe['lectures']:
            if l['type'] == 'evangile' and l.get('ref'):
                ev[os.path.basename(f)[1:11]] = re.sub(r'\s+', ' ', l['ref']).strip()
json.dump(ev, open(os.path.join(dest, 'evangiles.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(maj), 'prénoms', len(seuls), 'variantes', len(der), 'variantes au total', len(ev), 'évangiles')
