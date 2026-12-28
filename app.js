import * as c from './coeur.js';

const $ = s => document.querySelector(s), page = $('#page'), avis = $('#avis');
const esc = t => String(t ?? '').replace(/[&<>"']/g, x => `&#${x.charCodeAt(0)};`);
const CLE = 'bonne-fete-1';
// Adresse de installer.html. Vide : aucun lien n'est ajouté aux messages.
const LIEN_APP = 'https://millebii.github.io/bonne-fete/installer.html';
const PUB = `\n\nMessage préparé avec l'application Bonne fête :\n${LIEN_APP}`;
const tel = window.Telephone; // présent seulement dans l'application Android
let acces = tel ? 'lecture' : '';
const S = Object.assign({ gens: null, tri: {}, nee: {}, faitA: {}, non: {}, date: {}, saint: {}, fait: {}, gros: false, evangile: true, nominis: true }, lire());
let base, evangiles, vue = { nom: 'accueil' }, filtre = '', annuler = null, minuterie;

let aProgrammer;
function lire() { try { return JSON.parse(localStorage.getItem(CLE)) || {}; } catch { return {}; } }
function garder() {
  clearTimeout(aProgrammer); aProgrammer = setTimeout(() => { programmer(); noter(); }, 100);
  if (S.gens === null) return; // les exemples ne sont pas enregistrés
  try { localStorage.setItem(CLE, JSON.stringify(S)); } catch { dire("Attention : ce navigateur n'enregistre pas vos choix."); }
}
const trouve = (table, p) => { for (const k of p.cles) if (Object.hasOwn(table, k)) return table[k]; };
const pose = (table, p, v) => p.cles.forEach(k => { if (v === undefined) delete table[k]; else table[k] = v; });
const jour = (d, o = {}) => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...o });
const maj = t => t[0].toUpperCase() + t.slice(1);
const enClair = mmjj => { const [m, j] = mmjj.split('-').map(Number); return new Date(2028, m - 1, j).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er '); };
const de = n => (/^[aeiouyh]/.test(c.cle(n)) ? "d'" : 'de ') + esc(n);
const AVANCE = 1; // on ne souhaite pas plus d'un jour à l'avance
const brut = n => (/^[aeiouyh]/.test(c.cle(n)) ? "d'" : 'de ') + n;
// Android garde aussi les choix dans le carnet : ils survivent à une réinstallation.
const CHOIX = ['tri', 'non', 'date', 'saint', 'nee'];
let frais = false; // les contacts viennent d'être relus : leurs numéros de fiche sont sûrs
function noter() {
  if (!tel?.noter || !frais || !S.gens) return;
  const l = [];
  for (const p of S.gens) {
    const ids = p.cles.filter(k => k.startsWith('id|')).map(k => k.slice(3)); if (!ids.length) continue;
    const v = {}; for (const k of CHOIX) { const x = trouve(S[k], p); if (x !== undefined) v[k] = x; }
    if (CHOIX.some(k => v[k] !== p.choix?.[k])) { l.push({ ids, ...v }); p.choix = v; }
  }
  if (l.length) tel.noter(JSON.stringify(l));
}
/** Reprend du carnet les choix que l'application ne connaît pas. */
function reprendre() {
  let n = 0;
  for (const p of S.gens) { const neuf = CHOIX.filter(k => p.choix?.[k] !== undefined && trouve(S[k], p) === undefined && (k !== 'saint' || trouve(S.date, p) === undefined || trouve(S.date, p) === p.choix.date));
    neuf.forEach(k => pose(S[k], p, p.choix[k])); if (neuf.length) n++; }
  return n;
}
/** Confie au téléphone les rappels de l'année : { 'AAAA-MM-JJ': { n, titre, texte } }. */
function programmer() {
  if (!tel?.programmer || !base) return;
  const jours = {};
  for (const x of fetes()) if (x.n >= 0 && !x.fait) (jours[c.dateCle(x.d)] ??= []).push((x.anniv ? "l'anniversaire " : 'la fête ') + brut(x.p.nom));
  for (const [j, l] of Object.entries(jours)) jours[j] = l.length === 1 ? { n: 1, titre: `C'est ${l[0]}`, texte: 'Touchez ici pour envoyer un message.' }
    : { n: l.length, titre: `${l.length} messages à envoyer aujourd'hui`, texte: maj(l.join(', ')) + '.' };
  tel.programmer(JSON.stringify(jours));
}
/** La fiche Nominis du saint fêté ce jour-là ; s'il n'est pas identifié, leur page du jour. */
function nominis(d, prenom) {
  const id = base.saints[c.jourCle(d)]?.[prenom], [j, m, a] = [d.getDate(), d.getMonth() + 1, d.getFullYear()];
  return 'https://nominis.cef.fr/contenus/' + (id ? `saint/${id}/${encodeURIComponent(prenom)}` : `fetes/${j}/${m}/${a}/${j}-${encodeURIComponent(maj(d.toLocaleDateString('fr-FR', { month: 'long' })))}-${a}`) + '.html';
}
/** Le saint de cette personne : celui choisi à la main, sinon celui de son prénom à cette date. */
function sonSaint(p, j = saFete(p)) {
  const n = trouve(S.date, p) === j && trouve(S.saint, p);
  return n ? { nom: n, saint: base.majeurs[c.cle(n)]?.[j] || '' } : c.saintDe(petit(p), j, base);
}
const petit = p => c.prenomSeul(p.prenom, base); // pour s'adresser à la personne, et trouver sa fête
const nomme = s => s.saint || s.nom;
function lienSaint(p, d) {
  const s = sonSaint(p, c.jourCle(d)), autre = s && c.cle(s.nom) !== c.cle(petit(p));
  return `<p class="sonsaint">${autre ? `${esc(petit(p))} se fête avec ${esc(s.nom)}.<br>` : ''}<a href="${nominis(d, s?.nom)}" target="_blank" rel="noopener">Voir ${s && base.saints[c.jourCle(d)]?.[s.nom] ? esc(nomme(s)) : `les saints du ${enClair(c.jourCle(d))}`} sur Nominis</a></p>`;
}
// Le lien de l'application se choisit message par message : il n'est jamais coché d'avance.
const coche = k => k === 'pub' ? !!vue.pub : S[k];
/** Ce qu'on peut ajouter au message, dans l'ordre. */
function ajouts(p, x) {
  const o = {}, s = x && sonSaint(p), ref = x && evangiles[c.dateCle(x.d)];
  if (x) o.nominis = `\n\n${s && base.saints[c.jourCle(x.d)]?.[s.nom] ? nomme(s) : `Les saints du ${enClair(c.jourCle(x.d))}`} :\n${nominis(x.d, s?.nom)}`;
  if (ref) o.evangile = c.message(petit(p), ref).slice(c.message(petit(p)).length);
  if (LIEN_APP) o.pub = PUB;
  return o;
}
const quand = n => n === 0 ? "Aujourd'hui" : n === 1 ? 'Demain' : n === -1 ? 'Hier' : n < 0 ? `Il y a ${-n} jours` : n < 7 ? `Dans ${n} jours` : '';

let exemples;
function lesGens() {
  if (S.gens) return S.gens;
  if (tel) return [];
  const auj = new Date(), du = n => { const d = new Date(auj); d.setDate(d.getDate() + n); return base.jours[c.jourCle(d)] || []; };
  const pr = [...new Set([du(0)[0], du(1)[0], du(3)[0], du(6).at(-1), 'Raymond', 'Catherine', 'Hugo', 'Monique', 'Antoine', 'Sébastien', 'Agnès'].filter(Boolean))];
  const noms = ['Vasseur', 'Delaunay', 'Perrin', 'Morel', 'Garnier', 'Lefort', 'Chevalier', 'Roche', 'Barbier', 'Fabre', 'Colin'];
  if (exemples) return exemples;
  exemples = c.ranger(pr.map((p, i) => ({ prenom: p, nom: `${p} ${noms[i]}`, tels: [`06 39 98 10 ${10 + i}`], favori: i === 0 || i === 3 || i === 4, naissance: p === 'Raymond' ? `1948-${c.jourCle(new Date(auj.getFullYear(), auj.getMonth(), auj.getDate() + 2))}` : '', societe: { Antoine: 'Garage du Pont', Monique: 'Cabinet Roche' }[p], mails: i % 2 ? [] : [`${c.cle(p)}@exemple.fr`] })));
  if (du(0)[0]) pose(S.date, exemples[0], c.jourCle(auj));
  return exemples;
}

const sorte = p => trouve(S.tri, p) || c.classer(p).sorte;
const saFete = p => trouve(S.date, p) || c.fetesDe(petit(p), base).usuelle;
const neLe = p => trouve(S.nee, p) || p.naissance;
const fermee = x => x.anniv ? S.faitA : S.fait;
const laquelle = b => fetes().find(x => x.p === lesGens()[b.dataset.p] && !!x.anniv === (b.dataset.k === 'a'));
const doute = p => sorte(p) === 'atrier';
const etiquette = p => doute(p) ? '<span class="etiquette">À trier</span>' : '';
const aUneFete = p => neLe(p) || saFete(p);
const aTrier = () => { const auj = new Date(), quand = p => Math.min(neLe(p) ? +c.anniversaire(neLe(p), auj).d : Infinity, saFete(p) ? +c.prochaine(saFete(p), auj, 0) : Infinity);
  return lesGens().filter(p => !trouve(S.non, p) && sorte(p) === 'atrier' && aUneFete(p)).map(p => [quand(p), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]); };

/** Toutes les fêtes à venir */
function fetes(auj = new Date(), pro = false) {
  const r = [];
  for (const p of lesGens()) {
    if (trouve(S.non, p) || (sorte(p) === 'pro') !== pro) continue; // dans le doute, on montre
    if (neLe(p)) { const a = c.anniversaire(neLe(p), auj); r.push({ p, d: a.d, age: a.age, anniv: true }); }
    const j = saFete(p);
    if (j) r.push({ p, d: c.prochaine(j, auj), saint: c.fetesDe(petit(p), base).dates[j] });
  }
  for (const x of r) { x.n = c.ecart(x.d, auj); x.fait = trouve(fermee(x), x.p) === x.d.getFullYear(); }
  return r.sort((a, b) => a.d - b.d || a.p.nom.localeCompare(b.p.nom));
}
const rang = p => lesGens().indexOf(p);

const bouton = (p, j, t, n = '') => `<button data-a="date" data-n="${esc(n)}" data-p="${rang(p)}" data-j="${j}">${t}</button>`;
/** Les saints dont le prénom commence par le mot cherché, puis ceux dont le nom le contient. */
function saints(mot) {
  const q = c.cle(mot); if (q.length < 2) return [];
  const r = [];
  for (const [j, noms] of Object.entries(base.jours)) for (const n of noms) {
    const s = base.majeurs[c.cle(n)]?.[j]; if (s === undefined) continue;
    const rangs = c.cle(n) === q ? 0 : c.cle(n).startsWith(q) ? 1 : `-${c.cle(s)}`.includes('-' + q) ? 2 : 9;
    if (rangs < 9) r.push({ j, n, s, o: rangs });
  }
  if (!r.some(x => x.o < 2)) for (const [j, s] of Object.entries(c.fetesDe(mot, base).dates)) r.push({ j, n: mot.trim(), s, o: 0 });
  return r.sort((a, b) => a.o - b.o || a.n.localeCompare(b.n) || a.j.localeCompare(b.j)).slice(0, 12);
}
const listeSaints = p => { const l = saints(vue.mot || ''); return l.map(x => bouton(p, x.j, `${esc(x.n)}, le ${enClair(x.j)}${x.s && c.cle(x.s) !== 'saint-' + c.cle(x.n) && c.cle(x.s) !== 'sainte-' + c.cle(x.n) ? `<br>${esc(x.s)}` : ''}`, x.n)).join('') || (c.cle(vue.mot || '').length > 1 ? '<p>Je ne trouve pas ce saint. Vous pouvez choisir la date plus bas.</p>' : ''); };
function saint() {
  const p = lesGens()[vue.p], j = saFete(p), f = c.fetesDe(petit(p), base).dates, autres = Object.keys(f).filter(x => x !== j).sort(), deux = n => String(n).padStart(2, '0');
  return `<section class="bande"><button data-a="laisser">← Retour</button><h2 style="margin-top:1.2rem">Quel est le saint ${de(p.nom)} ?</h2>
  <p>${j ? `Pour l'instant, sa fête est le <b>${enClair(j)}</b>${f[j] ? `, ${esc(f[j])}` : ''}.` : "L'application ne connaît pas de fête pour ce prénom."}</p>
  ${autres.length ? `<div class="pile" style="margin-bottom:1.4rem"><b>Ce prénom est aussi fêté :</b>${autres.map(x => bouton(p, x, `Le ${enClair(x)}${f[x] ? `, ${esc(f[x])}` : ''}`)).join('')}</div>` : ''}
  <div class="pile"><div><label for="mot">Écrivez le nom du saint</label><input type="search" id="mot" value="${esc(vue.mot)}" autocomplete="off"></div><div class="pile" id="trouves">${listeSaints(p)}</div></div></section>
  <section class="bande teinte"><h2>Ou choisissez la date</h2><div class="pile"><select id="jour" aria-label="Jour"><option value="">Jour</option>${Array.from({ length: 31 }, (_, i) => `<option value="${deux(i + 1)}">${i + 1}</option>`).join('')}</select><select id="mois" aria-label="Mois"><option value="">Mois</option>${Array.from({ length: 12 }, (_, i) => `<option value="${deux(i + 1)}">${new Date(2028, i, 1).toLocaleDateString('fr-FR', { month: 'long' })}</option>`).join('')}</select><button class="plein" data-a="datelibre" data-p="${vue.p}">Enregistrer cette date</button></div></section>`;
}

// ---- Mise à jour (application Android) : { info, etat }, etat valant 'accord', un pourcentage, 'installe', 'refus', 'patience', 'erreur' ou 'introuvable'
let neuve = {};
const libre = () => ['accueil', 'contacts'].includes(vue.nom) && !document.activeElement?.matches('input,select') && vue.nait === undefined;
window.majTrouvee = (info, demande) => { neuve = info && info.code === neuve.info?.code ? neuve : { info }; if (demande && !info) dire('Vous avez la dernière version.'); if (libre()) dessiner(); };
window.majEtat = e => { if (e === 'introuvable') return dire("Je n'ai pas pu vérifier. Êtes-vous connecté à Internet ?"); neuve.etat = e; if (libre()) dessiner(); };
function bandeau() {
  const { info, etat } = neuve; if (!info) return '';
  const bouton = t => `<button class="bouton" data-a="mettreajour">${t}</button>`;
  return `<div class="exemple neuve"><p><b>${typeof etat === 'number' ? `Téléchargement… ${etat} %` : 'Une nouvelle version est prête.'}</b><br>${
    typeof etat === 'number' ? 'Android vous demandera ensuite de confirmer.'
    : etat === 'accord' ? "Autorisez « Bonne fête » dans l'écran qui s'ouvre, puis revenez ici."
    : etat === 'installe' ? 'Touchez « Mettre à jour » dans la fenêtre du téléphone.'
    : etat === 'refus' ? "Il faut autoriser « Bonne fête » à installer sa nouvelle version."
    : etat === 'patience' ? 'Elle est en train d\'arriver. Réessayez dans cinq minutes.'
    : etat === 'erreur' ? "Le téléchargement n'a pas marché. Vérifiez la connexion à Internet."
    : `${esc(info.notes)} Vos choix sont gardés.`}</p>${typeof etat === 'number' ? '' : bouton(etat === undefined ? 'Mettre à jour' : 'Réessayer')}</div>`;
}
function accueil() {
  if (tel && acces !== 'ok' && !(S.gens || []).length) return acces === 'lecture' ? `<p class="attente">Lecture de vos contacts…</p>`
    : `<section class="bande"><h2>Je n'ai pas accès à vos contacts.</h2><p>L'application en a besoin pour trouver qui est fêté. Ils restent sur ce téléphone.</p><div class="pile"><button class="plein" data-a="autoriser">Autoriser</button></div></section>`;
  const reste = aTrier().length;
  const auj = new Date(), pas = vue.pas || 0, page = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate() + pas);
  const tout = fetes(auj), ici = fetes(page).filter(x => x.n === 0), noms = base.jours[c.jourCle(page)] || [];
  const fini = tout.filter(x => x.n < 0 && !x.fait), suite = tout.filter(x => x.n > 0);
  const liste = [...fini, ...suite], montre = vue.tout ? liste : liste.slice(0, 6);
  return `${bandeau()}${S.gens ? '' : `<div class="exemple"><p><b>Ces personnes sont des exemples.</b><br>Dans l'application Android, vos contacts arrivent tout seuls.</p><button class="bouton" data-a="aller" data-v="contacts">Ajouter mes proches</button></div>`}
  <section class="haut"><div class="ephemeride"><div class="bloc"><div class="mois">${esc(maj(page.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })))}</div>
    <div class="semaine">${esc(maj(page.toLocaleDateString('fr-FR', { weekday: 'long' })))}</div><div class="chiffre">${page.getDate()}</div>
    <div class="saints">${noms.length ? 'On fête les<b>' + noms.slice(0, 4).map(n => `<a href="${nominis(page, n)}" target="_blank" rel="noopener">${esc(n)}</a>`).join('') + '</b>' : 'Pas de prénom fêté'}</div></div>
    <div class="tourne"><button data-a="tourner" data-n="-1" ${pas <= -31 ? 'disabled' : ''}>← Avant</button><button data-a="tourner" data-n="1" ${pas >= 365 ? 'disabled' : ''}>Après →</button>${pas ? '<button class="retour" data-a="tourner" data-n="0">Revenir à aujourd\'hui</button>' : ''}<button class="retour" data-a="mois" data-m="${(page.getFullYear() - auj.getFullYear()) * 12 + page.getMonth() - auj.getMonth()}">Voir tout le mois</button></div></div>
  <div>${ici.length ? ici.map(x => `<div class="proche">${`<h2>C'est ${x.anniv ? "l'anniversaire" : 'la fête'} ${de(x.p.nom)}</h2>${etiquette(x.p)}${x.anniv ? '' : lienSaint(x.p, x.d)}${x.age ? `<p>${x.age} ans</p>` : ''}${x.fait ? `<p><b>✓ C'est souhaité</b></p><button data-a="pasfait" data-k="${x.anniv ? 'a' : 'f'}" data-p="${rang(x.p)}">Annuler</button>`
      : pas < -3 ? '<p>Cette date est passée.</p>' : `${pas > AVANCE ? `<p>${quand(pas) || `Dans ${pas} jours`}. Vous pourrez lui écrire à partir de la veille.</p>` : ''}<div class="rang">${pas > AVANCE ? '' : `<button class="plein" data-a="ecrire" data-k="${x.anniv ? 'a' : 'f'}" data-p="${rang(x.p)}">Lui souhaiter ${x.anniv ? 'son anniversaire' : 'sa fête'}</button>`}${sorte(x.p) === 'atrier' ? `<button data-a="ranger" data-s="proche" data-p="${rang(x.p)}">C'est un proche</button><button data-a="ranger" data-s="pro" data-p="${rang(x.p)}">C'est le travail</button>` : ''}${x.anniv ? '' : `<button data-a="choisir" data-p="${rang(x.p)}">Ce n'est pas le bon saint</button>`}<button data-a="non" data-p="${rang(x.p)}">Ne plus me proposer</button></div>`}`}</div>`).join('')
    : `<h2>Aucun de vos contacts n'est fêté ${pas ? 'ce jour-là' : "aujourd'hui"}.</h2>${suite.length && !pas ? `<p>${suite[0].anniv ? 'Le prochain anniversaire' : 'La prochaine fête'} : ${esc(petit(suite[0].p))}, ${esc(jour(suite[0].d))}.</p>` : ''}`}</div></section>
  ${reste ? `<section class="bande teinte"><h2>${reste > 1 ? `${reste} contacts à trier` : 'Un contact à trier'}</h2><p>Dites lesquels sont du travail, pour ne plus les voir dans le calendrier.</p><div class="rang"><button class="plein" data-a="aller" data-v="trier">Trier mes contacts</button></div></section>` : ''}
  <section class="bande"><h2>Fêtes et anniversaires à venir</h2>${liste.length ? `<ul class="liste">${montre.map(x => `<li><div><span class="quand">${[quand(x.n), jour(x.d)].filter(Boolean).map((t, i) => esc(i ? t : maj(t))).join(', ')}</span><h3>${esc(x.p.nom)}</h3>${etiquette(x.p)}${x.anniv ? `<span class="petit anniv">Anniversaire${x.age ? `, ${x.age} ans` : ''}</span>` : `<span class="petit">${x.saint ? `Fête, ${esc(x.saint)}` : 'Fête'}</span>`}</div>${x.fait ? `<span class="fait">✓ C'est souhaité</span>` : x.n > AVANCE ? `<button data-a="jour" data-n="${x.n}">Voir ce jour</button>` : `<button data-a="ecrire" data-k="${x.anniv ? 'a' : 'f'}" data-p="${rang(x.p)}">${x.n < 0 ? 'Souhaiter en retard' : 'Préparer le message'}</button>`}</li>`).join('')}</ul>
    ${liste.length > montre.length ? `<button data-a="tout">Voir toute l'année (${liste.length})</button>` : ''}` : `<p>Rien pour l'instant parmi vos contacts.</p>`}</section>
  <section class="bande teinte"><div class="rang"><button class="plein" data-a="aller" data-v="contacts">Mes contacts</button></div></section>`;
}

/** Le mois en grille : `vue.m` = nombre de mois après le mois en cours. */
function mois() {
  const auj = new Date(), m = vue.m || 0, un = new Date(auj.getFullYear(), auj.getMonth() + m, 1), nb = new Date(un.getFullYear(), un.getMonth() + 1, 0).getDate();
  const nom = (k, o = { month: 'long' }) => new Date(auj.getFullYear(), auj.getMonth() + k, 1).toLocaleDateString('fr-FR', o);
  const duMois = x => x.d.getMonth() === un.getMonth() && x.d.getFullYear() === un.getFullYear(), caches = new Set(fetes(un, true).filter(duMois).map(x => x.p)).size;
  const l = fetes(un).filter(duMois);
  const pas = j => c.ecart(new Date(un.getFullYear(), un.getMonth(), j), auj), vide = (un.getDay() + 6) % 7;
  const jours = Array.from({ length: nb }, (_, i) => { const j = i + 1, ici = l.filter(x => x.d.getDate() === j), k = ici.length, t = ici.filter(x => doute(x.p)).length;
    return `<button data-a="jour" data-n="${pas(j)}" class="${k > t ? 'fete' : ''} ${t ? 'atrier' : ''} ${pas(j) === 0 ? 'auj' : ''}" ${pas(j) > 365 ? 'disabled' : ''} aria-label="${j} ${nom(m)}${pas(j) === 0 ? ", aujourd'hui" : ''}${k ? `, ${k} ${k > 1 ? 'personnes' : 'personne'}${t ? `, dont ${t} à trier` : ''}` : ''}">${j}</button>`; }).join('');
  return `<section class="haut unique"><div><button data-a="aller" data-v="accueil">← Retour</button>
    <div class="mensuel"><h2 class="titre">${esc(maj(nom(m, { month: 'long', year: 'numeric' })))}</h2><div class="grille"><span aria-hidden="true">${['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'].join('</span><span aria-hidden="true">')}</span>${'<i></i>'.repeat(vide)}${jours}</div>
      <p class="legende"><span><b class="pion fete"></b>Un proche</span>${l.some(x => doute(x.p)) ? '<span><b class="pion atrier"></b>À trier</span>' : ''}${m ? '' : `<span><b class="pion auj"></b>Aujourd'hui</span>`}</p></div>
    <div class="tourne large"><button data-a="mois" data-m="${m - 1}" ${m <= 0 ? 'disabled' : ''}>← ${esc(maj(nom(m - 1)))}</button><button data-a="mois" data-m="${m + 1}" ${m >= 12 ? 'disabled' : ''}>${esc(maj(nom(m + 1)))} →</button></div></div></section>
  <section class="bande"><h2>À fêter en ${esc(nom(m))}</h2>${l.length ? `<ul class="liste">${l.map(x => `<li><div><span class="quand">${esc(maj(jour(x.d)))}</span><h3>${esc(x.p.nom)}</h3>${etiquette(x.p)}<span class="petit">${x.anniv ? `Anniversaire${x.age ? `, ${x.age} ans` : ''}` : 'Fête'}</span></div>${x.fait ? `<span class="fait">✓ C'est souhaité</span>` : `<button data-a="jour" data-n="${pas(x.d.getDate())}">Voir ce jour</button>`}</li>`).join('')}</ul>` : '<p>Personne ce mois-ci parmi vos contacts.</p>'}
  ${caches ? `<p style="margin-top:1.4rem">${caches > 1 ? `${caches} contacts du travail ne sont pas affichés` : "Un contact du travail n'est pas affiché"} ce mois-ci.</p><button data-a="onglet" data-s="pro">Voir les contacts du travail</button>` : ''}</section>`;
}

function ecrire() {
  const p = lesGens()[vue.p], x = fetes().find(f => f.p === p && !!f.anniv === !!vue.anniv), plus = ajouts(p, !vue.anniv && x);
  if (vue.texte === undefined) vue.texte = vue.anniv ? `Joyeux anniversaire ${petit(p)} !` : c.message(petit(p));
  if (!vue.complet) for (const k in plus) if (coche(k)) vue.texte += plus[k];
  vue.complet = true;
  const tel = p.tels[vue.t || 0];
  return `<section class="bande"><button data-a="aller" data-v="accueil">← Retour</button><h2 style="margin-top:1.2rem">Souhaiter ${vue.anniv ? 'son anniversaire' : 'sa fête'} à ${esc(p.nom)}</h2>
  <div class="message"><div><label for="texte">1. Relisez le message. Vous pouvez le changer.</label><textarea id="texte">${esc(vue.texte)}</textarea>
    ${[['nominis', 'Ajouter le lien vers son saint (Nominis)'], ['evangile', "Ajouter l'évangile du jour"], ['pub', "Faire connaître l'application"]].filter(([k]) => plus[k]).map(([k, t]) => `<label class="coche"><input type="checkbox" id="${k}" ${coche(k) ? 'checked' : ''}> ${t}</label>`).join('')}</div>
  <div class="pile"><label style="margin:0" for="${p.tels.length > 1 ? 'numero' : 'texte'}">2. Choisissez comment l'envoyer.</label>
    ${p.tels.length > 1 ? `<select id="numero">${p.tels.map((n, i) => `<option value="${i}" ${i == (vue.t || 0) ? 'selected' : ''}>${esc(c.lisible(n))}</option>`).join('')}</select>` : ''}
    <div class="pile" id="envois"></div>
    ${tel ? `<span class="petit">Téléphone : ${esc(c.lisible(tel))}</span>` : `<span class="petit">Pas de numéro de téléphone utilisable pour cette personne.</span>`}
    ${p.mails[0] ? `<span class="petit" style="overflow-wrap:anywhere">E-mail : ${esc(p.mails[0])}</span>` : ''}</div></div></section>
  <section class="bande teinte"><h2>3. C'est fait ?</h2><p>L'application ne peut pas savoir si le message est parti. Dites-le ici, elle ne vous le proposera plus cette année.</p>
    <div class="rang"><button class="plein" data-a="fait" data-k="${vue.anniv ? 'a' : 'f'}" data-p="${vue.p}">Oui, c'est fait</button><button data-a="non" data-p="${vue.p}">Ne plus me proposer cette personne</button></div></section>`;
}
// Les liens suivent le texte pendant la frappe, sans redessiner la zone de saisie.
function envois() {
  const z = $('#envois'), zone = $('#texte'); if (!z) return;
  zone.style.height = 'auto'; zone.style.height = zone.scrollHeight + 6 + 'px'; // tout le message se voit
  const p = lesGens()[vue.p], n = p.tels[vue.t || 0], t = encodeURIComponent(vue.texte), l = [];
  const fixe = n && /^33[1-589]/.test(n);
  if (n && !fixe) l.push([`https://wa.me/${n}?text=${t}`, 'Envoyer par WhatsApp'], [`sms:+${n}?&body=${t}`, 'Envoyer par SMS']);
  if (p.mails[0]) l.push([`mailto:${encodeURIComponent(p.mails[0]).replace('%40', '@')}?subject=${encodeURIComponent(vue.anniv ? 'Joyeux anniversaire !' : 'Bonne fête !')}&body=${t.replace(/%0A/g, '%0D%0A')}`, 'Envoyer par e-mail']);
  if (n) l.push([`tel:+${n}`, 'Appeler']);
  z.innerHTML = l.map(([h, x], i) => `<a class="bouton ${i ? '' : 'plein'}" href="${esc(h)}" target="_blank" rel="noopener">${x}</a>`).join('') + `<button data-a="copier">Copier le message</button>`;
}

function trier() {
  const l = aTrier(), p = l.find(x => !passes.has(x.cles[0])), fait = vue.triees || 0, total = fait + l.length;
  if (!p) return `<section class="bande"><div class="fiche"><h2>Le tri est terminé.</h2><p>Vous pouvez changer un classement à tout moment dans « Mes contacts ».</p><div class="pile"><button class="plein" data-a="aller" data-v="accueil">Voir les fêtes</button></div></div></section>`;
  const k = rang(p), info = p.tels[0] ? c.lisible(p.tels[0]) : p.mails[0] || '';
  return `<section class="bande"><button data-a="aller" data-v="accueil">← Retour</button><div class="fiche"><div class="jauge" role="img" aria-label="${fait} sur ${total}"><i style="width:${fait / total * 100}%"></i></div>
    <p style="margin:1.4rem auto 0">Qui est</p><h2>${esc(p.nom)} ?</h2><p class="petit" style="overflow-wrap:anywhere">${esc(info)}</p>
    <div class="pile"><button class="plein" data-a="ranger" data-s="proche" data-p="${k}">Un proche</button><button class="plein" data-a="ranger" data-s="pro" data-p="${k}">Le travail</button><button data-a="passer" data-p="${k}">Je verrai plus tard</button></div></div></section>`;
}
const passes = new Set();

const peutChoisir = () => { try { return 'contacts' in navigator && window.top === window; } catch { return false; } };
const ONGLETS = { proche: 'Proches', pro: 'Travail', atrier: 'À trier' };
function contacts() {
  const o = vue.onglet || 'proche', f = c.cle(filtre), tous = lesGens(), g = tous.filter(p => sorte(p) === o);
  const r = g.filter(p => c.cle(p.nom).includes(f)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const compte = s => tous.filter(p => sorte(p) === s).length;
  return `<section class="bande"><button data-a="aller" data-v="accueil">← Retour</button><h2 style="margin-top:1.2rem">Mes contacts</h2>
  <div class="onglets">${Object.entries(ONGLETS).map(([s, t]) => `<button data-a="onglet" data-s="${s}" class="${s === o ? 'plein' : ''}" aria-pressed="${s === o}">${t} (${compte(s)})</button>`).join('')}</div>
  <p>${{ proche: "Leurs fêtes et anniversaires s'affichent dans le calendrier.", pro: 'Leurs fêtes et anniversaires ne sont pas proposés.', atrier: "L'application ne sait pas où les ranger. En attendant, ils sont dans le calendrier." }[o]}</p>
  ${o === 'atrier' && aTrier().length ? `<button class="plein" data-a="aller" data-v="trier">Trier un par un</button>` : ''}
  ${tous.length > 8 ? `<label for="cherche" style="margin-top:1rem">Chercher un nom</label><input type="search" id="cherche" value="${esc(filtre)}" autocomplete="off">` : ''}
  <ul class="liste" style="margin-top:1.2rem">${r.slice(0, 60).map(p => {
    const j = saFete(p), son = j && sonSaint(p, j), k = rang(p), non = trouve(S.non, p), a = !trouve(S.tri, p) && c.classer(p).raison;
    const an = neLe(p), deux = n => String(n).padStart(2, '0');
    return `<li><div><h3>${esc(p.nom)}</h3><span class="petit">${non ? 'Ne plus proposer' : j ? `Fête le ${enClair(j)}${son ? `, ${esc(nomme(son))}` : ''}` : 'Pas de fête trouvée pour ce prénom'}${an ? `<br>Anniversaire le ${enClair(an.slice(-5))}` : ''}${a ? `<br>Classé ici : ${esc(a)}` : ''}</span></div>${vue.nait === k ? `<div class="large pile"><b>Quel jour est son anniversaire ?</b><select id="jour" aria-label="Jour"><option value="">Jour</option>${Array.from({ length: 31 }, (_, i) => `<option value="${deux(i + 1)}">${i + 1}</option>`).join('')}</select><select id="mois" aria-label="Mois"><option value="">Mois</option>${Array.from({ length: 12 }, (_, i) => `<option value="${deux(i + 1)}">${new Date(2028, i, 1).toLocaleDateString('fr-FR', { month: 'long' })}</option>`).join('')}</select><button class="plein" data-a="nee" data-p="${k}">Enregistrer</button></div>`
      : `<div class="pile">${non ? `<button data-a="oui" data-p="${k}">Proposer à nouveau</button>` : o !== 'pro' ? `<button data-a="choisir" data-p="${k}">${j ? "Ce n'est pas le bon saint" : 'Choisir son saint'}</button>` : ''}
      ${o === 'proche' && !non ? `<button data-a="naitre" data-p="${k}">${an ? "Changer l'anniversaire" : 'Ajouter son anniversaire'}</button>` : ''}
      ${o !== 'proche' ? `<button data-a="ranger" data-s="proche" data-p="${k}">C'est un proche</button>` : ''}${o !== 'pro' ? `<button data-a="ranger" data-s="pro" data-p="${k}">C'est le travail</button>` : ''}
      ${S.gens && p.ajout ? `<button data-a="retirer" data-p="${k}">Retirer de la liste</button>` : ''}</div>`}</li>`; }).join('') || `<li>${filtre ? 'Personne ne porte ce nom ici.' : 'Personne ici.'}</li>`}</ul>
  ${r.length > 60 ? `<p>Les 60 premiers sont affichés. Écrivez un nom pour trouver les autres.</p>` : ''}</section>
  <section class="bande teinte">
  <details ${vue.ajoute ? 'open' : ''}><summary>Ajouter quelqu'un à la main</summary><form class="pile" id="ajout" autocomplete="off"><div><label for="prenom">Son prénom</label><input id="prenom" type="text" value="${esc(vue.prenom)}" autocapitalize="words" required></div>
    <div><label for="tel">Son numéro de téléphone</label><input id="tel" type="tel" value="${esc(vue.tel)}"></div><button class="plein">Ajouter</button></form></details>
  ${tel ? '' : `<details><summary>J'ai un fichier de contacts</summary>${peutChoisir() ? `<button data-a="telephone">Choisir dans mon téléphone</button>` : ''}<label style="position:relative"><input type="file" id="fichier" accept=".vcf,.csv,text/vcard,text/x-vcard,text/csv"><span class="bouton">Ouvrir le fichier (.vcf ou .csv)</span></label></details>`}
  ${tel?.rappels ? tel.rappels() ? '<p>Le téléphone vous prévient à 9 heures les jours de fête et d\'anniversaire.</p>' : '<p>Les rappels sont désactivés.</p><button data-a="activer">Activer les rappels</button>' : ''}
  ${tel?.noter ? '<p>Vos choix sont aussi notés dans le carnet du téléphone, avec des étiquettes « Bonne fête ». Vous les retrouverez si vous réinstallez l\'application.</p>' : ''}${tel?.version ? `<h3 style="margin:1rem 0 .4rem">Version ${esc(tel.version())}</h3>${neuve.info ? bandeau() : '<button data-a="chercher">Chercher une mise à jour</button>'}` : ''}<p class="petit" style="margin-top:1rem">L'application n'envoie vos contacts nulle part.${tel?.version ? ' Elle va sur Internet seulement pour chercher sa mise à jour.' : ''}<br>Prénoms et saints : <a href="https://nominis.cef.fr" target="_blank" rel="noopener">nominis.cef.fr</a></p>
  ${S.gens ? (vue.efface ? `<h3 style="margin:1rem 0">Effacer tous vos choix ?</h3><div class="rang"><button class="plein" data-a="effacer">Oui, tout effacer</button><button data-a="garder">Non, garder</button></div>` : `<button data-a="demande">Tout effacer de cet appareil</button>`) : ''}</section>`;
}

function dessiner(haut) {
  page.innerHTML = { accueil, saint, mois, ecrire, contacts, trier }[vue.nom]();
  envois();
  document.documentElement.classList.toggle('gros', S.gros);
  $('#taille').textContent = S.gros ? 'Texte normal' : 'Texte plus gros';
  if (haut) { avis.textContent = ''; scrollTo(0, 0); page.focus({ preventScroll: true }); }
}
function dire(t, defaire) {
  clearTimeout(minuterie); annuler = defaire || null; avis.textContent = '';
  const s = document.createElement('span'); s.textContent = t; avis.append(s);
  const b = document.createElement('button'); b.textContent = defaire ? 'Annuler' : 'Fermer'; b.dataset.a = defaire ? 'annuler' : 'fermer'; avis.append(b);
  minuterie = setTimeout(() => { avis.textContent = ''; }, 15000);
}
// Les numéros enregistrés n'ont plus leur « + » : on le remet avant de réunir les fiches.
const anciens = () => (S.gens || []).map(g => ({ ...g, choix: undefined, tels: g.tels.map(t => '+' + t) }));
function charger(gens) {
  if (!gens.length) return dire("Je n'ai trouvé aucun contact dans ce fichier. Il doit se terminer par .vcf ou .csv.");
  if (!S.gens) Object.assign(S, { tri: {}, nee: {}, faitA: {}, non: {}, date: {}, saint: {}, fait: {} }); // on oublie les choix faits sur les exemples
  S.gens = c.ranger([...anciens().filter(g => g.ajout), ...gens.map(g => ({ ...g, tels: g.tels.map(t => '+' + t) }))]); filtre = ''; vue = { nom: 'accueil' }; garder(); dessiner(true);
  bilan();
}
function bilan(repris) {
  const n = s => S.gens.filter(p => sorte(p) === s).length;
  dire(`${S.gens.length} contacts : ${n('proche')} proches, ${n('pro')} pour le travail, ${n('atrier')} à trier.${repris ? ` J'ai retrouvé vos choix pour ${repris} d'entre eux.` : ''}`);
}
// ---- Application Android : l'import se fait à chaque ouverture, sans rien demander.
window.contactsRecus = liste => {
  const premier = !S.gens; acces = 'ok';
  // Pas de mise à jour au milieu d'un message, du tri ou d'une saisie.
  if (S.gens && (['ecrire', 'trier', 'saint'].includes(vue.nom) || document.activeElement?.matches('input,select') || vue.nait !== undefined && S.gens && vue.nom === 'contacts')) return;
  const l = typeof liste === 'string' ? JSON.parse(liste) : liste;
  S.gens = c.ranger([...anciens().filter(g => g.ajout), ...l]); frais = true; const repris = reprendre(); garder();
  if (base) dessiner();
  if (premier && base) bilan(repris);
};
window.contactsRefuses = () => { acces = 'refus'; if (base) dessiner(); };
window.programmer = programmer;
window.retour = () => {
  if (vue.nom === 'saint') { actions.laisser(); return true; }
  if (vue.nom === 'accueil' && !vue.pas) return false; vue = { nom: 'accueil' }; dessiner(true); return true; };

let anime = false;
function tourner(n) {
  const v = n ? Math.max(-31, Math.min(365, (vue.pas || 0) + n)) : 0; if (v === (vue.pas || 0)) return;
  const ancien = $('.bloc').cloneNode(true); vue.pas = v; dessiner();
  if (!anime && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
    anime = true; ancien.classList.add('arrachee'); ancien.setAttribute('aria-hidden', 'true'); $('.ephemeride').append(ancien);
    setTimeout(() => { ancien.remove(); anime = false; }, 450);
  }
  $(`[data-a=tourner][data-n="${n}"]`)?.focus({ preventScroll: true });
}
let x0 = null;
document.addEventListener('touchstart', e => { x0 = e.target.closest('.bloc') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
document.addEventListener('touchend', e => { if (!x0) return; const t = e.changedTouches[0], dx = t.clientX - x0[0]; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(t.clientY - x0[1])) tourner(dx < 0 ? 1 : -1); x0 = null; });
document.addEventListener('submit', e => {
  if (e.target.id !== 'ajout') return; e.preventDefault();
  const nom = $('#prenom').value.trim(), tel = $('#tel').value.trim();
  if (!nom) return dire('Écrivez son prénom.');
  if (tel && !c.numero(tel)) return dire("Ce numéro n'a pas l'air complet. Vérifiez-le.");
  if (!S.gens) Object.assign(S, { gens: [], tri: {}, nee: {}, faitA: {}, non: {}, date: {}, saint: {}, fait: {} });
  S.gens = c.ranger([...anciens(), { prenom: nom.split(/\s+/)[0], nom, tels: tel ? [tel] : [], mails: [], ajout: true }]);
  garder(); vue = { nom: 'contacts', ajoute: true }; filtre = ''; dessiner();
  const j = c.fetesDe(nom.split(/\s+/)[0], base).usuelle;
  dire(`C'est noté pour ${nom}${j ? `. Sa fête : le ${enClair(j)}.` : ', mais je ne connais pas de fête pour ce prénom.'}`);
});

const actions = {
  mettreajour: () => { neuve.etat = 'accord'; dessiner(); tel.mettreAJour(); },
  chercher: () => { dire('Je regarde…'); tel.chercherMiseAJour(true); },
  autoriser: () => tel.autoriser(),
  activer: () => tel.activerRappels(),
  onglet: b => { vue = { nom: 'contacts', onglet: b.dataset.s }; filtre = ''; dessiner(); },
  passer: (b, p) => { passes.add(p.cles[0]); dessiner(); },
  ranger: (b, p) => { const avant = trouve(S.tri, p), n = vue.triees || 0, v = b.dataset.s; pose(S.tri, p, v); if (vue.nom === 'trier') vue.triees = n + 1; garder(); dessiner();
    dire(`${p.nom} : ${v === 'pro' ? 'travail' : 'proche'}.`, () => { pose(S.tri, p, avant); if (vue.nom === 'trier') vue.triees = n; }); },
  tourner: b => tourner(+b.dataset.n),
  mois: b => { const deja = vue.nom === 'mois'; vue = { nom: 'mois', m: Math.max(0, Math.min(12, +b.dataset.m)) }; dessiner(!deja); },
  jour: b => { vue = { nom: 'accueil', pas: Math.max(-31, Math.min(365, +b.dataset.n)) }; dessiner(true); },
  retirer: (b, p) => { const avant = S.gens; S.gens = avant.filter(g => g !== p); garder(); dessiner(); dire(`Retiré de la liste : ${p.nom}.`, () => { S.gens = avant; }); },
  aller: b => { vue = { nom: b.dataset.v }; dessiner(true); },
  tout: () => { vue.tout = true; dessiner(); },
  ecrire: (b, p) => { vue = { nom: 'ecrire', p: rang(p), anniv: b.dataset.k === 'a' }; dessiner(true); },
  fait: (b, p) => { const x = laquelle(b), T = b.dataset.k === 'a' ? S.faitA : S.fait, a = (x ? x.d : new Date()).getFullYear(), avant = trouve(T, p);
    pose(T, p, a); garder(); vue = { nom: 'accueil' }; dessiner(true); dire(`C'est noté pour ${petit(p)}.`, () => pose(T, p, avant)); },
  naitre: (b, p) => { vue.nait = rang(p); dessiner(); },
  nee: (b, p) => { const j = c.naissance(`${$('#mois').value}-${$('#jour').value}`); if (!j) return dire('Choisissez le jour et le mois.');
    const avant = trouve(S.nee, p); pose(S.nee, p, j); delete vue.nait; garder(); dessiner(); dire(`Anniversaire ${brut(petit(p))} : le ${enClair(j)}.`, () => pose(S.nee, p, avant)); },
  pasfait: (b, p) => { pose(b.dataset.k === 'a' ? S.faitA : S.fait, p); garder(); dessiner(); },
  non: (b, p) => { pose(S.non, p, 1); garder(); if (vue.nom === 'ecrire') vue = { nom: 'accueil' }; dessiner(); dire(`${p.nom} ne sera plus proposé.`, () => pose(S.non, p)); },
  oui: (b, p) => { pose(S.non, p); garder(); dessiner(); },
  choisir: (b, p) => { vue = { nom: 'saint', p: rang(p), avant: vue }; dessiner(true); },
  date: (b, p) => { const avant = trouve(S.date, p), saint = trouve(S.saint, p); pose(S.date, p, b.dataset.j); pose(S.saint, p, base.jours[b.dataset.j]?.includes(b.dataset.n) ? b.dataset.n : undefined); garder(); vue = vue.avant; dessiner(true); dire(`Fête ${brut(petit(p))} : le ${enClair(b.dataset.j)}.`, () => { pose(S.date, p, avant); pose(S.saint, p, saint); }); },
  datelibre: (b, p) => { const j = c.naissance(`${$('#mois').value}-${$('#jour').value}`); if (!j) return dire('Choisissez le jour et le mois.'); b.dataset.j = j; actions.date(b, p); },
  laisser: () => { vue = vue.avant; dessiner(true); },
  copier: async () => { if (tel) { tel.copier(vue.texte); return dire('Message copié. Collez-le où vous voulez.'); } try { await navigator.clipboard.writeText(vue.texte); dire('Message copié. Collez-le où vous voulez.'); } catch { $('#texte').select(); dire('Le message est sélectionné. Choisissez « Copier ».'); } },
  telephone: async () => { try { const r = await navigator.contacts.select(['name', 'tel', 'email'], { multiple: true });
    if (r.length) charger(c.ranger([...anciens(), ...r.map(x => ({ prenom: '', nom: x.name?.[0] || '', tels: x.tel || [], mails: x.email || [] }))])); } catch { dire("Le téléphone n'a pas ouvert les contacts. Essayez avec un fichier."); } },
  demande: () => { vue.efface = true; dessiner(); }, garder: () => { vue.efface = false; dessiner(); },
  effacer: () => { passes.clear(); try { localStorage.removeItem(CLE); } catch {} Object.assign(S, { gens: null, tri: {}, nee: {}, faitA: {}, non: {}, date: {}, saint: {}, fait: {} }); exemples = null; frais = false; vue = { nom: 'accueil' }; dessiner(true); dire('Tout est effacé de cet appareil.'); tel?.oublier?.(); tel?.lire(); },
  annuler: () => { annuler?.(); avis.textContent = ''; garder(); dessiner(); }, fermer: () => { avis.textContent = ''; },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (b) actions[b.dataset.a](b, lesGens()[b.dataset.p]);
});
$('#taille').addEventListener('click', () => { S.gros = !S.gros; garder(); dessiner(); });
document.addEventListener('input', e => {
  if (e.target.id === 'texte') { vue.texte = e.target.value; vue.modifie = true; envois(); }
  if (e.target.id === 'prenom' || e.target.id === 'tel') vue[e.target.id] = e.target.value;
  if (e.target.id === 'mot') { vue.mot = e.target.value; $('#trouves').innerHTML = listeSaints(lesGens()[vue.p]); }
  if (e.target.id === 'cherche') { filtre = e.target.value; const q = e.target.selectionStart; dessiner(); const i = $('#cherche'); i.focus(); i.setSelectionRange(q, q); }
});
document.addEventListener('change', async e => {
  if (e.target.id === 'numero') { vue.t = +e.target.value; dessiner(); }
  if (['nominis', 'evangile', 'pub'].includes(e.target.id)) {
    const p = lesGens()[vue.p], plus = ajouts(p, !vue.anniv && fetes().find(f => f.p === p && !f.anniv)), la = {};
    if (e.target.id === 'pub') vue.pub = e.target.checked; else { S[e.target.id] = e.target.checked; garder(); }
    // On retire les ajouts restés intacts puis on les remet dans l'ordre ; le texte de la personne ne bouge pas.
    for (const k in plus) { la[k] = vue.texte.includes(plus[k]); vue.texte = vue.texte.replace(plus[k], ''); }
    la[e.target.id] = e.target.checked;
    vue.texte = vue.texte.trimEnd(); for (const k in plus) if (la[k]) vue.texte += plus[k];
    dessiner();
  }
  if (e.target.id === 'fichier' && e.target.files[0]) {
    try { const o = await e.target.files[0].arrayBuffer(); let t;
      try { t = new TextDecoder('utf-8', { fatal: true }).decode(o); } catch { t = new TextDecoder('windows-1252').decode(o); }
      charger(c.lireFichier(t)); } catch { dire("Ce fichier n'a pas pu être lu."); }
  }
});
let vuLe = c.dateCle(new Date());
document.addEventListener('visibilitychange', () => { const j = c.dateCle(new Date()); if (!document.hidden && j !== vuLe) { vuLe = j; if (vue.nom === 'accueil') dessiner(); } });

const json = f => fetch(f).then(r => { if (!r.ok) throw r.status; return r.json(); });
async function demarrer(d) {
  if (d?.vue) vue = d.vue;
  try { [base, evangiles] = await Promise.all([json('data/prenoms.json'), json('data/evangiles.json').catch(() => ({}))]); dessiner(); tel?.lire(); tel?.chercherMiseAJour?.(false); }
  catch { page.innerHTML = `<p class="attente">Le calendrier ne s'est pas ouvert. Vérifiez votre connexion, puis rechargez la page.</p>`; }
}
const chaud = window.claude?.hot;
chaud?.snapshot?.(() => ({ vue }));
if (chaud?.ready) chaud.ready(demarrer); else demarrer(chaud?.data);
if (!tel && window.top === window && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
