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
  assert.equal(c.fetesDe('Hugo', base).sur, false); assert.equal(c.fetesDe('Théo', base).sur, true);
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
