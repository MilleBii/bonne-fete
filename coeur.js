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
/** Les fêtes d'un prénom : { usuelle: 'MM-JJ' retenue d'office, dates: { 'MM-JJ': 'Saint …' } } */
export function fetesDe(prenom, base) {
  const seule = k => a(base.majeurs, k) ? base.majeurs[k] : a(base.variantes, k) ? Object.fromEntries(Object.keys(base.variantes[k]).map(j => [j, ''])) : null;
  const usuelle = k => a(base.usuel, k) ? base.usuel[k] : Object.keys(seule(k))[0];
  const entier = cle(prenom);
  if (seule(entier)) return { usuelle: usuelle(entier), dates: seule(entier) };
  // Prénom composé inconnu : Marie-Claire suit Claire, Jean-Louis suit Louis, Anne-Marie suit Anne.
  const parties = entier.split('-').filter(p => p.length > 2 && !PARTICULES.has(p) && seule(p));
  if (!parties.length) return { usuelle: '', dates: {} };
  return { usuelle: usuelle(parties.findLast(p => p !== 'marie') || 'marie'), dates: Object.assign({}, ...parties.map(seule)) };
}

/** Bien des carnets ont le nom entier dans la case « Prénom » : Emmanuel Barré → Emmanuel. Jean Paul et Tata Monique restent entiers. */
export function prenomSeul(prenom, base) {
  const mots = prenom.trim().split(/\s+/), connu = t => a(base.majeurs, cle(t)) || a(base.variantes, cle(t));
  if (mots.length < 2) return prenom.trim();
  if (/^(belle|beau|grand|grande|petit|petite)$/.test(cle(mots[0])) && !connu(mots[1])) return mots.slice(0, 2).join(' '); // Belle Maman
  const i = mots.findIndex(connu);
  if (i > 0) return FAMILLE.test(cle(mots[i - 1])) ? mots.slice(i - 1, i + 1).join(' ') : mots[i];
  if (i < 0) return FAMILLE.test(cle(prenom)) ? prenom.trim() : mots[0];
  return connu(mots[1]) && (/^(jean|marie|anne)$/.test(cle(mots[0])) || connu(mots[0] + '-' + mots[1])) ? mots.slice(0, 2).join(' ') : mots[0];
}
/** Le saint que suit ce prénom à cette date : Nina, le 14 janvier → { nom: 'Nino', saint: 'Sainte Nino' }. */
export function saintDe(prenom, jour, base) {
  const entier = cle(prenom), parties = entier.split('-').filter(p => p.length > 2 && !PARTICULES.has(p)).reverse();
  for (const k of [entier, ...parties.filter(p => p !== 'marie'), ...parties.filter(p => p === 'marie')]) {
    const nom = a(base.majeurs, k) && a(base.majeurs[k], jour) ? base.jours[jour].find(n => cle(n) === k) : a(base.variantes, k) && base.variantes[k][jour];
    if (nom) return { nom, saint: base.majeurs[cle(nom)]?.[jour] || '' };
  }
  return null;
}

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
    if (nom === 'BEGIN' && /vcard/i.test(v)) { c = { prenom: '', nom: '', tels: [], mails: [], societe: '', groupes: [] }; continue; }
    if (!c) continue;
    if (/QUOTED-PRINTABLE/i.test(tete)) v = qp(v);
    if (nom === 'TEL') { if (/\bWORK\b/i.test(tete)) c.travail ??= true; else c.travail = false; }
    if (nom === 'N') c.prenom = clair(v.split(/(?<!\\);/)[1] || '');
    else if (nom === 'FN') c.nom = clair(v);
    else if (nom === 'TEL') c.tels.push(clair(v).replace(/^tel:/i, ''));
    else if (nom === 'EMAIL') c.mails.push(clair(v));
    else if (nom === 'ORG') c.societe = clair(v.replace(/(?<!\\);/g, ' ')).trim();
    else if (nom === 'BDAY') c.naissance = v.trim();
    else if (nom === 'CATEGORIES') c.groupes = clair(v).split(',');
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
    T = ou(/^(?!.*(type|label|libelle)).*(phone|telephone|mobile|portable|^tel)/), M = ou(/^(?!.*(type|label|libelle)).*(mail)/), O = ou(/^(organization-name|organization-1-name|company|societe|entreprise)$/), B = ou(/^(birthday|bday|anniversaire|date-de-naissance)$/), G = ou(/^(labels|group-membership|categories)$/);
  return ranger(lignes.map(l => {
    const lit = I => I.map(i => (l[i] || '').trim()).filter(Boolean), prenom = lit(P)[0] || '';
    return { prenom, naissance: lit(B)[0], societe: lit(O)[0] || '', groupes: lit(G).flatMap(x => x.split(' ::: ')), nom: lit(F)[0] || [prenom, lit(N)[0]].filter(Boolean).join(' '),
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
    if (g.id) reperes.push('id|' + g.id);
    const deja = reperes.map(r => vus.get(r)).find(Boolean);
    const p = deja || { nom, prenom, tels: [], mails: [], cles: [] };
    if (!deja) sortie.push(p);
    p.tels = [...new Set([...p.tels, ...tels])].sort((a, b) => estMobileFrancais(b) - estMobileFrancais(a));
    p.mails = [...new Set([...p.mails, ...mails])];
    p.cles = [...new Set([...p.cles, ...reperes])];
    const nee = naissance(g.naissance); if (nee && !(p.naissance?.length > 5)) p.naissance = nee;
    for (const k of ['societe', 'compte', 'favori', 'travail', 'ajout']) if (!p[k] && g[k]) p[k] = g[k];
    if (g.choix) p.choix = { ...g.choix, ...p.choix };
    if (g.groupes?.length) p.groupes = [...new Set([...(p.groupes || []), ...g.groupes])];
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

/** Date de naissance → « AAAA-MM-JJ », ou « MM-JJ » si l'année manque. */
export function naissance(t) {
  const m = /^(?:(\d{4})-?|--)(\d\d)-?(\d\d)(?!\d)/.exec(t || '') || /^()(\d\d)-(\d\d)$/.exec(t || '');
  if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > new Date(2028, +m[2], 0).getDate()) return '';
  return (m[1] && m[1] > '1604' ? m[1] + '-' : '') + m[2] + '-' + m[3]; // 1604 : « sans année » sur iPhone
}
/** Prochain anniversaire ; un 29 février se fête le 28 les années ordinaires. */
export function anniversaire(nee, auj) {
  const mj = nee.slice(-5); let d = prochaine(mj === '02-29' ? '02-28' : mj, auj);
  if (mj === '02-29' && new Date(d.getFullYear(), 1, 29).getMonth() === 1) d = new Date(d.getFullYear(), 1, 29);
  return { d, age: nee.length > 5 ? d.getFullYear() - +nee.slice(0, 4) : 0 };
}

// ---- Proche ou travail ?
const FAMILLE = /(^|-)(maman|papa|mamie|mamy|mami|papi|papy|meme|pepe|tata|tatie|tante|tonton|oncle|cousin|cousine|parrain|marraine|frere|soeur|fils|fille|belle-mere|beau-pere)(-|$)/;
const METIER = /(^|-)(plombier|plomberie|chauffagiste|electricien|electricite|garage|garagiste|docteur|dr|medecin|dentiste|kine|kinesitherapeute|osteopathe|infirmier|infirmiere|pharmacie|hopital|clinique|cabinet|notaire|avocat|avocate|maitre|banque|assurance|assurances|mairie|ecole|college|lycee|taxi|coiffeur|coiffeuse|coiffure|veterinaire|agence|service|sav|client|fournisseur|boulot|travail|bureau|collegue|sarl|sas|eurl|syndic|menuisier|peintre|macon|couvreur|jardinier|livreur|restaurant|hotel|comptable)(-|$)/;
const G_PROCHES = /(^|-)(famille|family|amis?|friends?|proches|copains|favoris|starred-in-android|voisins)(-|$)/;
const G_TRAVAIL = /(^|-)(travail|work|bureau|collegues?|coworkers?|pro|professionnels?|clients?|fournisseurs?|entreprise)(-|$)/;
const GRAND_PUBLIC = /@(gmail|googlemail|hotmail|outlook|live|msn|yahoo|ymail|orange|wanadoo|free|sfr|neuf|laposte|bbox|numericable|club-internet|aol|icloud|me|mac|gmx|protonmail|proton|exemple)\.|@pm\.me$/i;

/** Classement automatique, avec sa raison en clair. Dans le doute : 'atrier'. */
export function classer(p) {
  const nom = cle(p.nom), groupes = (p.groupes || []).map(cle);
  if (p.ajout) return { sorte: 'proche', raison: 'ajouté par vous' };
  if (FAMILLE.test(nom)) return { sorte: 'proche', raison: 'famille' };
  if (p.favori) return { sorte: 'proche', raison: 'dans vos favoris' };
  let g = groupes.findIndex(x => G_PROCHES.test(x)); if (g >= 0) return { sorte: 'proche', raison: `groupe « ${p.groupes[g]} »` };
  g = groupes.findIndex(x => G_TRAVAIL.test(x)); if (g >= 0) return { sorte: 'pro', raison: `groupe « ${p.groupes[g]} »` };
  if (p.societe) return { sorte: 'pro', raison: p.societe };
  if (METIER.test(nom)) return { sorte: 'pro', raison: 'métier dans le nom' };
  if (p.travail) return { sorte: 'pro', raison: 'coordonnées de travail' };
  if (/exchange|\beas\b|\.work/i.test(p.compte || '') && !GRAND_PUBLIC.test(p.compte)) return { sorte: 'pro', raison: 'compte professionnel' };
  if (p.mails.length && !p.mails.some(m => GRAND_PUBLIC.test(m))) return { sorte: 'pro', raison: 'adresse ' + p.mails[0].split('@')[1] };
  return { sorte: 'atrier', raison: '' };
}
