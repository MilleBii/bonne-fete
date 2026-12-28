import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import * as c from '../coeur.js';
const base = JSON.parse(readFileSync(new URL('../data/prenoms.json', import.meta.url)));
test('numéros', () => {
  assert.equal(c.numero('06 39 98 12 34'), '33639981234'); assert.equal(c.numero('+33 (0)6 39 98 12 34'), '33639981234');
  assert.equal(c.numero('0032 470 12 34 56'), '32470123456'); assert.equal(c.numero('3117'), null); assert.equal(c.numero('514 555 0123'), null);
  assert.equal(c.lisible('33639981234'), '06 39 98 12 34');
});
test('prénoms', () => {
  assert.deepEqual(Object.keys(c.fetesDe('MONIQUE', base).dates), ['08-27']);
  assert.equal(Object.keys(c.fetesDe('Catherine', base).dates).length, 4);
  assert.deepEqual(Object.keys(c.fetesDe('Jean-Pierre', base).dates), ['02-18']);
  assert.ok(c.fetesDe('Marie-Claire', base).dates['08-11']);
  assert.equal(c.fetesDe('Hugo', base).usuelle, '04-01'); assert.equal(c.fetesDe('Théo', base).usuelle, Object.keys(c.fetesDe('Théo', base).dates)[0]);
  assert.deepEqual(c.fetesDe('Plombier', base).dates, {}); assert.deepEqual(c.fetesDe('constructor', base).dates, {});
});
test('vCard : lignes pliées, quoted-printable, groupes, doublons', () => {
  const v = 'BEGIN:VCARD\r\nVERSION:2.1\r\nN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Durand;H=C3=A9l=C3=A8=\r\nne;;;\r\nFN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:H=C3=A9l=C3=A8ne Durand\r\nTEL;CELL:0639981234\r\nEND:VCARD\r\n'
    + 'BEGIN:VCARD\nVERSION:3.0\nN:Durand;Hélène;;;\nFN:Hélène Du\n rand\nitem1.TEL;type=CELL:+33 6 39 98 12 34\nEMAIL:h@exemple.fr\nEND:VCARD\nBEGIN:VCARD\nFN:Paul Petit\nTEL:0139980001\nTEL:0639980002\nEND:VCARD';
  const g = c.lireFichier(v);
  assert.equal(g.length, 2); assert.equal(g[0].prenom, 'Hélène'); assert.deepEqual(g[0].tels, ['33639981234']); assert.equal(g[0].mails[0], 'h@exemple.fr');
  assert.equal(g[1].prenom, 'Paul'); assert.equal(g[1].tels[0], '33639980002');
});
test('même numéro de maison pour un couple : deux personnes', () =>
  assert.equal(c.ranger([{ prenom: 'Anne', nom: 'Anne P', tels: ['0139980001'], mails: [] }, { prenom: 'Paul', nom: 'Paul P', tels: ['0139980001'], mails: [] }]).length, 2));
test('CSV Google', () => {
  const g = c.lireFichier('First Name,Last Name,Phone 1 - Label,Phone 1 - Value,E-mail 1 - Value\n"Ève","Le, Goff",Mobile,06 39 98 00 03 ::: 01 39 98 00 03,e@exemple.fr\n');
  assert.equal(g[0].nom, 'Ève Le, Goff'); assert.equal(g[0].tels.length, 2);
});
test('dates', () => {
  const a = new Date(2026, 11, 30, 23);
  assert.equal(c.dateCle(c.prochaine('01-02', a)), '2027-01-02'); assert.equal(c.dateCle(c.prochaine('12-28', a)), '2026-12-28');
  assert.equal(c.dateCle(c.prochaine('02-29', a)), '2028-02-29'); assert.equal(c.ecart(c.prochaine('12-28', a), a), -2);
  assert.equal(c.dateCle(c.prochaine('12-30', new Date(2027, 0, 1))), '2026-12-30');
});
test('message', () => {
  assert.match(c.message('Ève', 'Mt 2, 13-18'), /bible4\.me\/mt\/2\/13-18$/); assert.equal(c.lienEvangile('Lc 2, 22.39-40'), 'https://bible4.me/lc/2/22');
  assert.equal(c.message('Ève'), 'Bonne fête Ève !');
});

test('tri proches / travail', () => {
  const s = x => c.classer({ nom: '', mails: [], ...x }).sorte;
  assert.equal(s({ nom: 'Tata Monique' }), 'proche'); assert.equal(s({ nom: 'Paul Martin', favori: true, societe: 'Océ' }), 'proche');
  assert.equal(s({ nom: 'Paul Martin', societe: 'Océ' }), 'pro'); assert.equal(s({ nom: 'Gérard Plombier' }), 'pro'); assert.equal(s({ nom: 'Dr. Anne Leroy' }), 'pro');
  assert.equal(s({ nom: 'Anne', mails: ['a@mairie-ornans.fr'] }), 'pro'); assert.equal(s({ nom: 'Anne', mails: ['a@orange.fr'] }), 'atrier');
  assert.equal(s({ nom: 'Anne', mails: ['a@boite.fr', 'a@gmail.com'] }), 'atrier'); assert.equal(s({ nom: 'Andrée Salomé' }), 'atrier');
  assert.equal(s({ nom: 'Luc', groupes: ['Famille'] }), 'proche'); assert.equal(s({ nom: 'Luc', groupes: ['Collègues'] }), 'pro');
  assert.equal(s({ nom: 'Luc', compte: 'com.google.android.gm.exchange' }), 'pro');
});
test('société et numéro de travail lus dans une vCard', () => {
  const [g] = c.lireFichier('BEGIN:VCARD\nVERSION:3.0\nN:Martin;Paul;;;\nFN:Paul Martin\nORG:Océ;Ventes\nTEL;TYPE=WORK,VOICE:0139980001\nEND:VCARD');
  assert.equal(g.societe, 'Océ Ventes'); assert.equal(g.travail, true);
});
test('un contact dont le numéro change garde ses repères', () => {
  const a = c.ranger([{ id: 'x1', prenom: 'Luc', nom: 'Luc', tels: ['0639980001'], mails: [] }])[0], b = c.ranger([{ id: 'x1', prenom: 'Luc', nom: 'Luc', tels: ['0639980009'], mails: [] }])[0];
  assert.ok(a.cles.some(k => b.cles.includes(k)));
});

test('anniversaires', () => {
  assert.equal(c.naissance('1944-08-27'), '1944-08-27'); assert.equal(c.naissance('19440827'), '1944-08-27'); assert.equal(c.naissance('--08-27'), '08-27'); assert.equal(c.naissance('--0827'), '08-27');
  assert.equal(c.naissance('1604-08-27'), '08-27'); assert.equal(c.naissance('08-27'), '08-27'); assert.equal(c.naissance('1944-08-27T00:00:00Z'), '1944-08-27');
  for (const x of ['', null, '1944-13-01', '02-30', '27/08/1944']) assert.equal(c.naissance(x), '');
  const auj = new Date(2026, 11, 28), a = c.anniversaire('1944-01-02', auj); assert.equal(c.dateCle(a.d), '2027-01-02'); assert.equal(a.age, 83);
  assert.equal(c.dateCle(c.anniversaire('02-29', auj).d), '2027-02-28'); assert.equal(c.dateCle(c.anniversaire('02-29', new Date(2028, 0, 5)).d), '2028-02-29');
  const [g] = c.lireFichier('BEGIN:VCARD\nVERSION:3.0\nFN:Luc D\nBDAY:1950-03-04\nTEL:0639980001\nEND:VCARD'); assert.equal(g.naissance, '1950-03-04');
  assert.equal(c.lireFichier('First Name,Birthday,Phone 1 - Value\nLuc,--03-04,0639980001\n')[0].naissance, '03-04');
});

test('un saint n\'est proposé qu\'à une seule date', () => {
  for (const [k, d] of Object.entries(base.majeurs)) { const s = Object.values(d).filter(Boolean); assert.equal(new Set(s).size, s.length, k); }
  assert.deepEqual(Object.keys(c.fetesDe('Jean-Francois', base).dates), ['06-16']);
  assert.deepEqual(Object.keys(c.fetesDe('Christophe', base).dates), ['08-21']);
  assert.ok(Object.values(base.jours).every(j => j.length < 40));
});

test('une date est retenue d\'office pour chaque prénom', () => {
  for (const k of [...Object.keys(base.majeurs), ...Object.keys(base.variantes)]) { const f = c.fetesDe(k, base); assert.ok(f.usuelle in f.dates, k); }
  const d = { Grégoire: '09-03', Jean: '12-27', Catherine: '11-25', 'Marie-Claire': '08-11', 'Jean-Louis': '08-25', 'Anne-Marie': '07-26', Marie: '08-15', Xyzzy: '' };
  for (const [p, j] of Object.entries(d)) assert.equal(c.fetesDe(p, base).usuelle, j, p);
  assert.equal(base.saints['01-03']['Geneviève'], 355); assert.equal(base.saints['06-16']['Jean-François'], 9847);
  for (const s of Object.values(base.saints)) for (const id of Object.values(s)) assert.ok(id > 0);
});

test('le saint que suit un prénom', () => {
  assert.deepEqual(c.saintDe('Nina', '01-14', base), { nom: 'Nino', saint: 'Sainte Nino' });
  assert.equal(c.saintDe('Eddy', '01-05', base).nom, 'Edouard'); assert.equal(c.saintDe('Jean-Louis', c.fetesDe('Jean-Louis', base).usuelle, base).nom, 'Louis');
  assert.equal(c.saintDe('Nina', '05-05', base), null);
  for (const k of [...Object.keys(base.majeurs), ...Object.keys(base.variantes)]) assert.ok(c.saintDe(k, c.fetesDe(k, base).usuelle, base), k);
});

test('seulement le prénom dans le message', () => {
  const p = x => c.prenomSeul(x, base);
  for (const [x, y] of [['Emmanuel Barré', 'Emmanuel'], ['Paul Martin', 'Paul'], ['BARRÉ Emmanuel', 'Emmanuel'], ['Jean Paul', 'Jean Paul'], ['Jean-Paul Martin', 'Jean-Paul'], ['Marie Claire Dubois', 'Marie Claire'], ['Tata Monique', 'Tata Monique'], ['Dr Anne', 'Anne'], ['Xyzzy Quux', 'Xyzzy'], ['Emmanuel', 'Emmanuel'], ['Belle Maman', 'Belle Maman']]) assert.equal(p(x), y);
});
