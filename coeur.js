// Le cœur de l'app : aucune dépendance au navigateur, testé par test/coeur.test.js
const PARTICULES = new Set('de du le la van von ben el al da dos'.split(' '));

export function cle(texte) {
  return (texte || '').replace(/[œŒ]/g, 'oe').replace(/[æÆ]/g, 'ae')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[\s'’.\-]+/g, '-').replace(/^-+|-+$/g, '');
}

/** « 06 12 34 56 78 » → « 33612345678 ». Renvoie null plutôt qu'un numéro douteux. */
export function numero(brut, indicatif = '33') {
  const n = (brut || '').replace(/\(0\)/g, '').replace(/[^\d+]/g, '');
  if (/^\+\d{8,15}$/.test(n)) return n.slice(1);
  if (/^00\d{8,15}$/.test(n)) return n.slice(2);
  if (/^0[1-9]\d{8}$/.test(n)) return indicatif + n.slice(1);
  return null;
}
export const estMobileFrancais = n => /^33[67]/.test(n);
export const lisible = n => /^33\d{9}$/.test(n)
  ? ('0' + n.slice(2)).replace(/(\d\d)(?=\d)/g, '$1 ') : '+' + n;

const a = (o, k) => Object.hasOwn(o, k);
/** Les dates de fête d'un prénom : { sur: bool, dates: { 'MM-JJ': 'Saint …' } } */
export function fetesDe(prenom, base) {
  const entier = cle(prenom), dates = {};
  if (a(base.majeurs, entier)) return { sur: true, dates: base.majeurs[entier] };
  if (a(base.variantes, entier)) return variante(base.variantes[entier]);
  const parties = entier.split('-').filter(p => p.length > 2 && !PARTICULES.has(p));
  for (const p of parties) a(base.majeurs, p) && Object.assign(dates, base.majeurs[p]);
  if (Object.keys(dates).length) return { sur: true, dates };
  for (const p of parties) if (a(base.variantes, p)) return variante(base.variantes[p]);
  return { sur: false, dates: {} };
}
// Une variante à plusieurs dates (Hugo, Enzo…) n'est pas proposée d'office.
const variante = liste => ({ sur: liste.length === 1, dates: Object.fromEntries(liste.map(j => [j, ''])) });

const qp = t => {
  const o = [];
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(t.substr(i + 1, 2))) { o.push(parseInt(t.substr(i + 1, 2), 16)); i += 2; }
    else o.push(...new TextEncoder().encode(t[i]));
  }
  return new TextDecoder().decode(new Uint8Array(o));
};
const clair = t => t.replace(/\\n/gi, ' ').replace(/\\([,;:\\])/g, '$1').trim();

export function lireVCard(texte) {
  const lignes = [];
  for (const l of texte.replace(/\r\n?/g, '\n').split('\n')) {
    const p = lignes.length - 1;
    if (p >= 0 && /^[ \t]/.test(l)) lignes[p] += l.slice(1);
    else if (p >= 0 && /QUOTED-PRINTABLE/i.test(lignes[p].split(':')[0]) && lignes[p].endsWith('=')) lignes[p] = lignes[p].slice(0, -1) + l;
    else lignes.push(l);
  }
  const gens = []; let c = null;
  for (const l of lignes) {
    const i = l.indexOf(':'); if (i < 0) continue;
    const tete = l.slice(0, i), nom = tete.split(';')[0].replace(/^.*\./, '').toUpperCase();
    let v = l.slice(i + 1);
    if (nom === 'BEGIN' && /vcard/i.test(v)) { c = { prenom: '', nom: '', tels: [], mails: [] }; continue; }
    if (!c) continue;
    if (/QUOTED-PRINTABLE/i.test(tete)) v = qp(v);
    if (nom === 'N') c.prenom = clair(v.split(/(?<!\\);/)[1] || '');
    else if (nom === 'FN') c.nom = clair(v);
    else if (nom === 'TEL') c.tels.push(clair(v).replace(/^tel:/i, ''));
    else if (nom === 'EMAIL') c.mails.push(clair(v));
    else if (nom === 'END') { gens.push(c); c = null; }
  }
  return ranger(gens);
}

export function lireCSV(texte) {
  texte = texte.replace(/^\ufeff/, '');
  const tete = texte.split('\n')[0], sep = [',', ';', '\t'].sort((a, b) => tete.split(b).length - tete.split(a).length)[0];
  const lignes = [[]]; let champ = '', dans = false;
  for (let i = 0; i < texte.length; i++) {
    const x = texte[i];
    if (dans) { if (x === '"') { if (texte[i + 1] === '"') { champ += '"'; i++; } else dans = false; } else champ += x; }
    else if (x === '"') dans = true;
    else if (x === sep) { lignes.at(-1).push(champ); champ = ''; }
    else if (x === '\n') { lignes.at(-1).push(champ); champ = ''; lignes.push([]); }
    else if (x !== '\r') champ += x;
  }
  lignes.at(-1).push(champ);
  const cols = lignes.shift().map(cle);
  const ou = r => cols.map((c, i) => r.test(c) ? i : -1).filter(i => i >= 0);
  const P = ou(/^(first-name|given-name|prenom)$/), N = ou(/^(last-name|family-name|nom|nom-de-famille)$/),
    F = ou(/^(name|nom-complet|display-name|nom-affiche)$/),
    T = ou(/^(?!.*(type|label|libelle)).*(phone|telephone|mobile|portable|^tel)/), M = ou(/^(?!.*(type|label|libelle)).*(mail)/);
  return ranger(lignes.map(l => {
    const lit = I => I.map(i => (l[i] || '').trim()).filter(Boolean), prenom = lit(P)[0] || '';
    return { prenom, nom: lit(F)[0] || [prenom, lit(N)[0]].filter(Boolean).join(' '),
      tels: lit(T).flatMap(t => t.split(' ::: ')), mails: lit(M).flatMap(t => t.split(' ::: ')) };
  }));
}

export const lireFichier = t => /BEGIN:VCARD/i.test(t) ? lireVCard(t) : lireCSV(t);

/** Nettoie, et réunit les fiches en double (même numéro et même prénom, ou même nom sans numéro). */
export function ranger(gens) {
  const vus = new Map(), sortie = [];
  for (const g of gens) {
    const nom = g.nom || g.prenom, prenom = g.prenom || nom.split(/\s+/)[0];
    if (!nom || !prenom) continue;
    const tels = [...new Set(g.tels.map(t => numero(t)).filter(Boolean))], mails = [...new Set(g.mails.filter(m => m.includes('@')))];
    const reperes = [...tels, ...mails.map(m => m.toLowerCase())].map(r => cle(prenom) + '|' + r);
    if (!reperes.length) reperes.push('nom|' + cle(nom));
    const deja = reperes.map(r => vus.get(r)).find(Boolean);
    const p = deja || { nom, prenom, tels: [], mails: [], cles: [] };
    if (!deja) sortie.push(p);
    p.tels = [...new Set([...p.tels, ...tels])].sort((a, b) => estMobileFrancais(b) - estMobileFrancais(a));
    p.mails = [...new Set([...p.mails, ...mails])];
    p.cles = [...new Set([...p.cles, ...reperes])];
    if (nom.length > p.nom.length) p.nom = nom;
    reperes.forEach(r => vus.set(r, p));
  }
  return sortie;
}

export const jourCle = d => String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const dateCle = d => d.getFullYear() + '-' + jourCle(d);

/** Prochaine date (ou jusqu'à `retard` jours en arrière) où tombe « MM-JJ ». */
export function prochaine(mmjj, auj, retard = 3) {
  const [m, j] = mmjj.split('-').map(Number), debut = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate() - retard);
  for (let a = debut.getFullYear(); a < debut.getFullYear() + 9; a++) {
    const d = new Date(a, m - 1, j);
    if (d.getMonth() === m - 1 && d >= debut) return d;
  }
}
export const ecart = (d, auj) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(auj.getFullYear(), auj.getMonth(), auj.getDate())) / 864e5);

/** « Mt 2, 13-18 » → « bible4.me/mt/2/13-18 » ; un passage compliqué donne son premier verset. */
export function lienEvangile(ref) {
  const m = /(Mt|Mc|Lc|Jn) (\d+), ?(\d+)(?:-(\d+)$)?/.exec(ref || '');
  return m ? `https://bible4.me/${m[1].toLowerCase()}/${m[2]}/${m[3]}${m[4] ? '-' + m[4] : ''}` : '';
}
export function message(prenom, ref) {
  const lien = lienEvangile(ref);
  return `Bonne fête ${prenom} !` + (lien ? `\n\nL'évangile du jour : ${ref}\n${lien}` : '');
}
