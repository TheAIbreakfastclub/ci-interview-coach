import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadTeacherCorpus } from '../src/domain/corpus/validate.js';
import {
  caseCoverage, exportPublicCasePacks, loadEngineeringCasePacks, loadPrivateCasePacks,
  selectCaseVariant, studentBriefing,
} from '../src/domain/casepack/validate.js';
import type { CallCasePack, CasePackSet } from '../src/domain/casepack/schema.js';

const packsPath = 'private-sources/casepacks.v1.json';
const corpusPath = 'private-sources/corpus.v1.json';
const privateOptions = {
  skip: (!existsSync(packsPath) || !existsSync(corpusPath)) &&
      process.env.CI_COACH_REQUIRE_PRIVATE_CASEPACKS !== '1'
    ? 'Private CasePacks and corpus are excluded from public CI'
    : false,
};
function read(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as unknown;
}
function privateData() {
  const corpus = loadTeacherCorpus(read(corpusPath));
  return { corpus, set: loadPrivateCasePacks(read(packsPath), corpus) };
}
function byId(set: CasePackSet, id: string): CallCasePack {
  const pack = set.packs.find(item => item.id === id);
  assert.ok(pack, id);
  return pack;
}

test('loads independently authored engineering fixtures and denies product export', () => {
  const fixture = loadEngineeringCasePacks(read('tests/fixtures/casepacks.json'));
  assert.equal(fixture.packs.length, 2);
  const followup = byId(fixture, 'ENG-FOLLOWUP');
  assert.equal(followup.scenario, 'S2');
  assert.ok(followup.transitions.some(edge => edge.event === 'transfer'));
  const pack = byId(fixture, 'ENG-CONTACT');
  assert.equal(pack.sources.length, 0);
  assert.equal(selectCaseVariant(pack, 'fixture-seed').objectionId, null);
  assert.throws(() => exportPublicCasePacks(fixture), /publication is authorized/);
  const unsafe = structuredClone(fixture);
  byId(unsafe, pack.id).hidden.contact.phone = '020 1234 5678';
  assert.throws(() => loadEngineeringCasePacks(unsafe), /Invalid string/);
});

test('accepts ten private packs and covers every source prompt with two main scenarios', privateOptions, () => {
  const { corpus, set } = privateData();
  assert.equal(set.packs.length, 10);
  assert.equal(set.packs.filter(pack => pack.scenario === 'S1').length, 4);
  assert.equal(set.packs.filter(pack => pack.scenario === 'S2').length, 6);
  assert.equal(set.packs.reduce((count, pack) => count + pack.variants.length, 0), 38);
  const covered = [...caseCoverage(set.packs).keys()].sort();
  const expected = corpus.resources.filter(record =>
    record.kind === 'objection' || record.kind === 'interview-question').map(record => record.id).sort();
  assert.deepEqual(covered, expected);
  assert.equal(covered.length, 46);
  assert.throws(() => exportPublicCasePacks(set), /publication is authorized/);
  byId(set, 'S1-001').publication = 'authorized';
  assert.throws(() => exportPublicCasePacks(set), /publication is authorized/);
});

test('withholds hidden identities, recruitment information and branch choices from briefing', privateOptions, () => {
  const { corpus, set } = privateData();
  for (const pack of set.packs) {
    const brief = studentBriefing(pack);
    assert.deepEqual(Object.keys(brief).sort(), ['company', 'instruction', 'task']);
    assert.deepEqual(Object.keys(brief.company).sort(), ['country', 'name', 'sector', 'size']);
    const visible = JSON.stringify(brief);
    for (const secret of [pack.hidden.receptionist.name, pack.hidden.manager.name,
      pack.hidden.contact.email, pack.hidden.contact.phone, pack.company.domain]) {
      assert.ok(!visible.includes(secret));
    }
  }
  const pack = byId(set, 'S2-004');
  const malformed = {
    ...set, packs: set.packs.map(item => item === pack ? {
      ...item, briefing: { ...item.briefing, hiddenStatus: item.hidden.applicationStatus },
    } : item),
  };
  assert.throws(() => loadPrivateCasePacks(malformed, corpus), /unrecognized_keys/);
});

test('seeded selection only chooses authored variants and preserves an optional S2 interview', privateOptions, () => {
  const { set } = privateData();
  const interview = byId(set, 'S2-004');
  assert.equal(interview.scenario, 'S2');
  const invite = interview.transitions.find(edge => edge.event === 'invite-interview');
  assert.equal(invite?.when, 'interview-enabled');
  assert.ok(interview.transitions.some(edge => edge.event === 'agree-next-step' && edge.when === 'always'));
  const seen = new Set<string>();
  for (let i = 0; i < 128; i++) {
    const seed = `J3-${i}`;
    const picked = selectCaseVariant(interview, seed);
    assert.deepEqual(picked, selectCaseVariant(interview, seed));
    assert.ok(interview.variants.includes(picked));
    seen.add(picked.id);
  }
  assert.equal(seen.size, interview.variants.length);
  assert.ok(interview.variants.some(variant => variant.interviewQuestions.length === 0));
  assert.ok(set.packs.filter(pack => pack !== interview)
    .every(pack => pack.variants.every(variant => variant.interviewQuestions.length === 0)));
});

test('rejects duplicate IDs, wrong provenance, contradictory facts and incompatible role references', privateOptions, () => {
  const { corpus, set } = privateData();
  const duplicate = structuredClone(set);
  duplicate.packs.push(byId(duplicate, 'S1-001'));
  assert.throws(() => loadPrivateCasePacks(duplicate, corpus), /Duplicate CasePack/);
  const dangling = structuredClone(set);
  byId(dangling, 'S1-001').sources.push({ sourceId: 'SRC-WORDBANK' });
  assert.throws(() => loadPrivateCasePacks(dangling, corpus), /Invalid source reference/);
  const unavailable = structuredClone(set);
  byId(unavailable, 'S2-001').hidden.managerAccess = 'available';
  assert.throws(() => loadPrivateCasePacks(unavailable, corpus), /Contradictory scenario facts/);
  const conflicting = structuredClone(set);
  const alternative = byId(conflicting, 'S1-004').variants[0];
  assert.ok(alternative);
  alternative.objectionId = 'O01';
  assert.throws(() => loadPrivateCasePacks(conflicting, corpus), /Incompatible variant/);
  const incompatible = structuredClone(corpus);
  const reference = incompatible.resources.find(item => item.id === 'O03');
  assert.ok(reference);
  reference.situations = [{ scenario: 'S2', role: 'manager' }];
  assert.throws(() => loadPrivateCasePacks(set, incompatible), /role-incompatible corpus reference/);
});

test('rejects illegal transitions, missing optional coverage and unreachable mandatory objectives', privateOptions, () => {
  const { corpus, set } = privateData();
  const illegal = structuredClone(set);
  const end = byId(illegal, 'S2-006').transitions.find(edge => edge.event === 'accept-refusal');
  assert.ok(end);
  end.to = 'reception';
  assert.throws(() => loadPrivateCasePacks(illegal, corpus), /Invalid transition/);
  const unreachable = structuredClone(set);
  const applicable = byId(unreachable, 'S2-004').objectives.find(item => item.criterion === 'respond-to-interview');
  assert.ok(applicable);
  applicable.mandatory = true;
  assert.throws(() => loadPrivateCasePacks(unreachable, corpus), /Mandatory objective unreachable/);
  const incomplete = structuredClone(set);
  const target = byId(incomplete, 'S2-004').variants.find(variant => variant.interviewQuestions.includes('Q12'));
  assert.ok(target);
  target.interviewQuestions = ['Q11'];
  assert.throws(() => loadPrivateCasePacks(incomplete, corpus), /Incomplete objection and interview coverage/);
});
