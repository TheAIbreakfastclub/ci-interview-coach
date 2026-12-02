import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { build } from 'vite';
import { exportPublicCorpus, loadCorpus, loadTeacherCorpus } from '../src/domain/corpus/validate.js';
import type { Corpus, PedagogicalResource } from '../src/domain/corpus/schema.js';

const teacherPath = 'private-sources/corpus.v1.json';
const hasTeacherCorpus = existsSync(teacherPath);
const privateOptions = {
  skip: !hasTeacherCorpus && process.env.CI_COACH_REQUIRE_PRIVATE_CORPUS !== '1'
    ? 'Private corpus is excluded from public CI'
    : false,
};
function json(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as unknown;
}
function teacher(): Corpus {
  return loadTeacherCorpus(json(teacherPath));
}
function record(corpus: Corpus, id: string): PedagogicalResource {
  const match = corpus.resources.find(resource => resource.id === id);
  assert.ok(match, id);
  return match;
}

test('loads the empty public release and rejects unauthorized or self-approved additions', () => {
  const publicCorpus = exportPublicCorpus(json('resources/public-corpus.json'));
  assert.deepEqual(publicCorpus, { version: '1.0.0', sources: [], resources: [] });
  const source = {
    id: 'SRC-FIXTURE', version: '1.0.0', title: 'Synthetic fixture', kind: 'project',
    purpose: 'Verify access controls.', constraints: ['Test only.'],
    situations: [{ scenario: 'S1', role: 'receptionist' }],
  };
  for (const publication of [{ status: 'withheld' }, { status: 'authorized', approvalRef: 'self-approval' }]) {
    const candidate: unknown = { ...publicCorpus, sources: [{ ...source, publication }] };
    assert.equal(loadCorpus(candidate).sources.length, 1);
    assert.throws(() => exportPublicCorpus(candidate), /Publication is not authorized/);
  }
  assert.throws(() => loadCorpus({ ...publicCorpus, unmanaged: true }), /unrecognized_keys/);
});

test('public build refuses an entry pointing at the private source tree', async () => {
  await assert.rejects(() => build({
    configLoader: 'native',
    logLevel: 'silent',
    build: { write: false, rollupOptions: { input: './private-sources/fixture-not-present.json' } },
  }), /Protected project material cannot enter the public build/);
});

test('validates the private source banks, roles, pages and linked strategies', privateOptions, () => {
  const corpus = teacher();
  assert.equal(corpus.sources.length, 5);
  assert.equal(corpus.resources.length, 131);
  const rows = new Map<string, [string, string]>();
  const transcript = readFileSync('docs/PEDAGOGICAL_CORPUS.md', 'utf8');
  for (const match of transcript.matchAll(/^\| ([OQ]\d{2}) \| (.*?) \| (.*?) \|[ \t\r]*$/gm)) {
    const [, id, prompt, guidance] = match;
    assert.ok(id && prompt && guidance);
    assert.ok(!rows.has(id), id);
    rows.set(id, [prompt, guidance]);
  }
  assert.equal(rows.size, 46);
  const objections = corpus.resources.filter(resource => resource.kind === 'objection');
  const questions = corpus.resources.filter(resource => resource.kind === 'interview-question');
  assert.equal(objections.length, 34);
  assert.equal(questions.length, 12);
  for (const item of [...objections, ...questions]) {
    const expected = rows.get(item.id);
    assert.ok(expected);
    assert.equal(item.prompt, expected[0]);
    const strategy = record(corpus, 'RS-' + item.id);
    assert.equal(strategy.kind, 'response-strategy');
    assert.equal(strategy.guidance, expected[1]);
    assert.equal(strategy.wording, 'non-prescriptive');
  }
  assert.ok(corpus.sources.some(source => source.id === 'SRC-WORDBANK' && source.kind === 'missing'));
  assert.throws(() => exportPublicCorpus(corpus), /Publication is not authorized/);
});

test('rejects duplicate identifiers, missing banks, wrong scope and dangling references', privateOptions, () => {
  const duplicate = teacher();
  duplicate.resources.push(record(duplicate, 'O01'));
  assert.throws(() => loadTeacherCorpus(duplicate), /Duplicate identifier/);

  const missing = teacher();
  missing.resources = missing.resources.filter(item => item.id !== 'Q12' && item.id !== 'RS-Q12');
  assert.throws(() => loadTeacherCorpus(missing), /Expected exactly 12/);

  const role = teacher();
  record(role, 'Q01').situations = [{ scenario: 'S2', role: 'receptionist' }];
  record(role, 'RS-Q01').situations = [{ scenario: 'S2', role: 'receptionist' }];
  assert.throws(() => loadTeacherCorpus(role), /Unexpected source or scope/);

  const page = teacher();
  record(page, 'O01').sources = [{ sourceId: 'SRC-ANSWER-KEY', page: 3 }];
  assert.throws(() => loadTeacherCorpus(page), /Invalid source reference/);

  const dangling = teacher();
  record(dangling, 'O01').sources = [{ sourceId: 'SRC-UNKNOWN', page: 1 }];
  assert.throws(() => loadTeacherCorpus(dangling), /Invalid source reference/);

  const wordbank = teacher();
  record(wordbank, 'O01').sources = [{ sourceId: 'SRC-WORDBANK' }];
  assert.throws(() => loadTeacherCorpus(wordbank), /Invalid source reference/);

  const strategy = teacher();
  const linked = record(strategy, 'RS-O01');
  assert.equal(linked.kind, 'response-strategy');
  linked.targetId = 'MISSING-TARGET';
  assert.throws(() => loadTeacherCorpus(strategy), /Invalid or duplicate strategy link/);
});

test('keeps dated requirements, possible assignments and learner competencies distinct', privateOptions, () => {
  const corpus = teacher();
  const institutional = corpus.resources.filter(item => item.kind === 'institutional');
  assert.equal(institutional.filter(item => item.force === 'required-in-2022-document').length, 4);
  assert.ok(institutional.every(item => item.currency === 'school-confirmation-required'));

  const claim = record(corpus, 'INST-EXAM-REPORT');
  assert.equal(claim.kind, 'institutional');
  claim.force = 'arrangement-in-2022-document';
  assert.throws(() => loadTeacherCorpus(corpus), /Unsupported or contradictory/);

  const invented = teacher();
  const original = record(invented, 'INST-EXAM-REPORT');
  assert.equal(original.kind, 'institutional');
  assert.throws(() => loadTeacherCorpus({
    ...invented,
    resources: invented.resources.map(item => item === original ? { ...item, topic: 'visa-permit' } : item),
  }), /Invalid option/);

  const activity = record(teacher(), 'ACT-01');
  assert.equal(activity.kind, 'placement-activity');
  assert.equal(activity.applicability, 'possible-assignment');
  const competence = record(teacher(), 'COMP-01');
  assert.equal(competence.kind, 'competency');
  assert.equal(competence.attainment, 'to-develop');
  assert.equal(competence.learnerEvidenceRequiredForClaim, true);
});
