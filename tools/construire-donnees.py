"""Construit data/prenoms.json et data/evangiles.json.

Usage : python tools/construire-donnees.py <dossier-des-réponses> <dossier-des-pages>
Le dossier contient nMM-JJ.json (nominis.cef.fr/json/nominis.php?jour=&mois=&annee=)
et aAAAA-MM-JJ.json (api.aelf.org/v1/messes/AAAA-MM-JJ/france).
Le second contient MM-JJ.html (nominis.cef.fr/contenus/fetes/J/M/2028/x.html) pour les jours à plusieurs
prénoms : seules ces pages disent de quel prénom vient une variante (Nina de Nino).
"""
import glob, html, json, os, re, sys, unicodedata

def cle(s):
    s = unicodedata.normalize('NFD', html.unescape(s).replace('œ', 'oe').replace('Œ', 'oe').replace('æ', 'ae'))
    s = ''.join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r"[\s'’.\-]+", '-', s).strip('-')

# Saints que Nominis inscrit à deux dates : fiche → (date gardée, date écartée).
# On garde la date du calendrier français courant, ou celle que dit leur notice.
DOUBLES = {
    260: ('01-14', '12-15'), 1589: ('07-29', '06-04'), 662: ('02-18', '04-16'), 9847: ('06-16', '12-31'),
    888: ('03-30', '04-27'), 10838: ('10-26', '04-09'), 1892: ('10-28', '11-21'), 974: ('04-14', '06-14'),
    2006: ('10-12', '04-24'), 1532: ('07-19', '05-08'), 1181: ('05-19', '08-29'), 1614: ('08-03', '05-20'),
    2092: ('10-28', '06-19'), 1357: ('06-20', '12-02'), 1600: ('07-12', '07-01'), 121: ('11-23', '07-02'),
    5652: ('09-06', '02-08'), 1472: ('07-08', '12-08'), 9638: ('07-21', '12-17'), 1563: ('08-21', '07-25'), 8: ('11-05', '11-03'), 2: ('11-14', '11-15'),
}

LIEES = {}
for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fiches-liees.txt'), encoding='utf-8'):
    if l.strip() and l[0] != '#':
        fiche, noms = l[6:].split(' = ')
        for n in noms.split(','): LIEES[l[:5], n.strip()] = fiche

def nom_du_saint(jour, prenom, saints):
    # D'abord le saint dont le nom porte ce prénom ; à défaut, rien.
    for groupe in saints.values():
        if not isinstance(groupe, dict): continue
        for s in groupe.values():
            v = s.get('valeur') if isinstance(s, dict) else ''
            if v and f'-{cle(prenom)}-' in f'-{cle(re.sub("[,()]", " ", v))}-': return v, int(s['id']), re.sub('<[^>]+>', '', s.get('resume') or '').strip()
    fiche = LIEES.pop((jour, prenom), None)
    for groupe in saints.values():
        for s in groupe.values() if fiche and isinstance(groupe, dict) else ():
            if isinstance(s, dict) and html.unescape(s.get('valeur') or '').startswith(fiche): return html.unescape(s['valeur']), int(s['id']), re.sub('<[^>]+>', '', s.get('resume') or '').strip()
    assert not fiche, f'{jour} {prenom} : pas de fiche « {fiche} »'
    return '', 0, ''

def familles(j, majeurs):
    # variante → prénom principal, pour ce jour
    t = open(os.path.join(pages, j + '.html'), encoding='utf-8').read()
    r = {}
    for bloc in re.split(r'class="list-group-item list-group-item-action" >', t)[1:]:
        nom = html.unescape(re.search(r'<h5>(.*?)</h5>', bloc, re.S)[1]).split(' (')[0].strip()  # « Nino (pour les églises d'Orient) »
        if nom not in majeurs: continue
        for v in re.findall(r'<a class="sexe[^"]*" href="/contenus/prenom/[^"]*">([^<]*)</a>', bloc): r.setdefault(cle(html.unescape(v)), nom)
    return r

src, pages = sys.argv[1:3]
dest = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
maj, der, jours, liens = {}, {}, {}, {}
for f in sorted(glob.glob(os.path.join(src, 'n*.json'))):
    j = os.path.basename(f)[1:6]
    r = json.load(open(f, encoding='utf-8'))['response']
    p = r.get('prenoms') or {}
    m = p.get('majeurs') or {}
    noms = list(m)
    jours[j] = noms
    for n in noms:
        maj.setdefault(cle(n), {})[j] = s = nom_du_saint(j, n, r.get('saints') or {})
        if s[1]: liens.setdefault(j, {})[n] = s[1]  # fiche du saint de ce jour
    derives = p.get('derives') or {}
    f = familles(j, m) if derives and len(noms) > 1 else {}
    for n in derives:
        der.setdefault(cle(n), {})[j] = noms[0] if len(noms) == 1 else f.get(cle(n), '')
assert not LIEES, f'fiches-liees.txt, lignes inutiles : {LIEES}'
def ecarter(dates):
    """Dates en trop : la seconde date d'un saint dont la première est aussi présente."""
    return {b for i, (a, b) in DOUBLES.items() if a in dates and b in dates and (not isinstance(dates, dict) or dates[b][1] in (0, i))}
for k, d in maj.items():
    for j in ecarter(d):
        del d[j]
        jours[j] = [n for n in jours[j] if cle(n) != k] or jours[j]
    noms = [v[0] for v in d.values()]
    fiches = {v[1] for v in d.values() if v[1] and noms.count(v[0]) > 1}
    assert len(fiches) == sum(1 for v in d.values() if v[0] and noms.count(v[0]) > 1), f'{k} : un même saint à deux dates, compléter DOUBLES'
    # Deux saints différents du même nom : on dit qui ils sont.
    qui = {j: v[2].split(' (')[0] for j, v in d.items() if v[1] in fiches}
    if len(set(qui.values())) < len(qui): # deux martyres : on ajoute l'année
        qui = {j: q + re.sub(r'.*?(\d+)\)?$', r" vers l'an \1", d[j][2]) for j, q in qui.items()}
    maj[k] = {j: f'{v[0]}, {qui[j][0].lower()}{qui[j][1:]}' if j in qui else v[0] for j, v in d.items()}
der = {k: {j: d[j] for j in sorted(d.keys() - ecarter(set(d)))} for k, d in der.items()}
assert all(n for d in der.values() for n in d.values()), 'variante sans prénom principal'
# Variantes (Monica, Théo, Hugo…)
seuls = {k: v for k, v in der.items() if k not in maj}
# Une seule date retenue d'office pour chaque prénom qui en a plusieurs.
usuel = {}
for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dates-usuelles.txt'), encoding='utf-8'):
    if l.strip() and l[0] != '#':
        j, *noms = l.split()
        for n in noms:
            assert j in maj.get(n, seuls.get(n, ())), f'{n} : {j} inconnu'
            usuel[n] = j
for k, d in maj.items(): assert len(d) == 1 or k in usuel, f'{k} : compléter dates-usuelles.txt'
def parent(k, dates):
    # La variante suit le prénom dont elle vient ; s'il y en a plusieurs, celui dont elle a les dates, le plus ressemblant d'abord.
    noms, dates = {cle(n) for n in dates.values() if n}, list(dates)
    if len(noms) == 1:
        m = maj[noms.pop()]; u = usuel.get(next(k for k in maj if maj[k] is m)) or next(iter(m))
        if u in dates: return u
    pre = lambda m: len(os.path.commonprefix([k, m]))
    memes = [m for m in maj if set(maj[m]) == set(dates)]
    if memes: return usuel[max(memes, key=pre)]
    proches = [m for m in maj if (usuel.get(m) or next(iter(maj[m]))) in dates]
    m = max(proches, key=pre, default=None)
    return (usuel.get(m) or next(iter(maj[m]))) if m and pre(m) > 1 else dates[0]
for k, d in seuls.items():
    if len(d) > 1 and k not in usuel: usuel[k] = parent(k, d)
json.dump({'source': 'https://nominis.cef.fr', 'majeurs': maj, 'variantes': seuls, 'jours': jours, 'usuel': usuel, 'saints': liens},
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
