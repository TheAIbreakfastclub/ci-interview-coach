import { corpusSchema } from './schema.js';
import type { Corpus, PedagogicalResource, Situation } from './schema.js';

const institution = {
  'location-change': [1, 'required-in-2022-document', 'amend-agreement-on-location-change'],
  'teacher-supervision': [3, 'arrangement-in-2022-document', 'teacher-available-on-request'],
  'host-supervision': [3, 'arrangement-in-2022-document', 'host-guides-and-supports-assessment'],
  'exam-report': [4, 'required-in-2022-document', 'prepare-exam-report'],
  'exam-documents': [4, 'required-in-2022-document', 'bring-relevant-exam-documents'],
  'completion-certificate': [4, 'required-in-2022-document', 'host-certificate-for-exam-registration'],
} as const;
const scope = ({ scenario, role }: Situation) => `${scenario}:${role}`;
const scopes = (situations: Situation[]) => situations.map(scope).sort().join(',');

export function loadCorpus(input: unknown): Corpus {
  const corpus = corpusSchema.parse(input);
  const seen = new Set<string>();
  for (const { id, situations } of [...corpus.sources, ...corpus.resources]) {
    if (seen.has(id)) throw new Error(`Duplicate identifier: ${id}`);
    seen.add(id);
    if (new Set(situations.map(scope)).size !== situations.length) {
      throw new Error(`Duplicate scenario and role: ${id}`);
    }
  }
  const sources = new Map(corpus.sources.map(source => [source.id, source]));
  const resources = new Map(corpus.resources.map(resource => [resource.id, resource]));
  const claimed = new Set<string>();
  for (const source of corpus.sources) {
    if ((source.kind === 'document') !== (source.pages !== undefined) ||
        (source.kind === 'missing' && (source.locator || source.publication.status !== 'withheld'))) {
      throw new Error(`Invalid source metadata: ${source.id}`);
    }
  }
  for (const resource of corpus.resources) {
    const referencedKinds = new Set<string>();
    for (const ref of resource.sources) {
      const source = sources.get(ref.sourceId);
      if (!source || source.kind === 'missing' ||
          (source.pages === undefined ? ref.page !== undefined : !ref.page || ref.page > source.pages)) {
        throw new Error(`Invalid source reference: ${resource.id}`);
      }
      referencedKinds.add(source.kind);
      if (resource.publication.status === 'authorized' && source.publication.status !== 'authorized') {
        throw new Error(`Resource depends on a withheld source: ${resource.id}`);
      }
      const allowed = new Set(source.situations.map(scope));
      if (resource.situations.some(situation => !allowed.has(scope(situation)))) {
        throw new Error(`Resource exceeds source scope: ${resource.id}`);
      }
    }
    const expectedOrigin = {
      'source-derived': 'document', 'teacher-requirement': 'teacher', 'original-extension': 'project',
    }[resource.origin];
    if (!referencedKinds.has(expectedOrigin)) throw new Error(`Origin mismatch: ${resource.id}`);

    if ((resource.kind === 'placement-context' || resource.kind === 'croc') &&
        (resource.origin !== 'teacher-requirement' || !resource.sources.some(ref => ref.sourceId === 'SRC-TEACHER'))) {
      throw new Error(`Invalid teacher provenance: ${resource.id}`);
    }
    if (resource.kind === 'response-strategy') {
      const target = resources.get(resource.targetId);
      if (!target || (target.kind !== 'objection' && target.kind !== 'interview-question') ||
          scopes(target.situations) !== scopes(resource.situations) || claimed.has(resource.targetId)) {
        throw new Error(`Invalid or duplicate strategy link: ${resource.id}`);
      }
      claimed.add(resource.targetId);
    }
    if (resource.kind === 'institutional') {
      const [page, force, action] = institution[resource.topic];
      const verified = resource.sources.some(ref => ref.sourceId === 'SRC-PLACEMENT' && ref.page === page);
      if (!verified || resource.origin !== 'source-derived' || resource.force !== force || resource.action !== action ||
          claimed.has(resource.topic)) {
        throw new Error(`Unsupported or contradictory institutional claim: ${resource.id}`);
      }
      claimed.add(resource.topic);
    }
    if (resource.kind === 'placement-activity' || resource.kind === 'competency') {
      const page = resource.kind === 'placement-activity' ? 3 : 2;
      if (resource.origin !== 'source-derived' ||
          !resource.sources.some(ref => ref.sourceId === 'SRC-PLACEMENT' && ref.page === page)) {
        throw new Error(`Incorrect placement provenance: ${resource.id}`);
      }
    }
  }
  return corpus;
}

export function loadTeacherCorpus(input: unknown): Corpus {
  const corpus = loadCorpus(input);
  const registry = [
    ['SRC-ANSWER-KEY', 'document', 2], ['SRC-PLACEMENT', 'document', 5],
    ['SRC-TEACHER', 'teacher', undefined], ['SRC-PROJECT', 'project', undefined],
    ['SRC-WORDBANK', 'missing', undefined],
  ] as const;
  if (corpus.sources.length !== registry.length || registry.some(([id, kind, pages]) =>
    !corpus.sources.some(source => source.id === id && source.kind === kind && source.pages === pages))) {
    throw new Error('Unexpected teacher source registry');
  }
  const byId = new Map(corpus.resources.map(record => [record.id, record]));
  for (const [prefix, kind, count] of [['O', 'objection', 34], ['Q', 'interview-question', 12]] as const) {
    if (corpus.resources.filter(record => record.kind === kind).length !== count) {
      throw new Error(`Expected exactly ${count} ${kind} entries`);
    }
    for (let i = 1; i <= count; i++) {
      const id = prefix + String(i).padStart(2, '0');
      const record = byId.get(id);
      const isObjection = prefix === 'O';
      const page = isObjection && i <= 23 ? 1 : 2;
      const scenario = isObjection && i <= 2 ? 'S1' : 'S2';
      const role = isObjection && i <= 7 ? 'receptionist' : 'manager';
      if (record?.kind !== kind || record.origin !== 'source-derived' || record.sources.length !== 1 ||
          record.sources[0]?.sourceId !== 'SRC-ANSWER-KEY' || record.sources[0]?.page !== page ||
          scopes(record.situations) !== `${scenario}:${role}`) {
        throw new Error(`Unexpected source or scope for ${id}`);
      }
      const strategy = byId.get(`RS-${id}`);
      if (strategy?.kind !== 'response-strategy' || strategy.targetId !== id ||
          strategy.origin !== record.origin || strategy.sources.length !== 1 ||
          strategy.sources[0]?.sourceId !== 'SRC-ANSWER-KEY' || strategy.sources[0]?.page !== page) {
        throw new Error(`Missing or misattributed strategy for ${id}`);
      }
    }
  }
  const expected: [PedagogicalResource['kind'], number][] = [
    ['response-strategy', 46], ['croc', 4], ['placement-context', 1], ['placement-activity', 8],
    ['competency', 14], ['institutional', 6], ['communication-rule', 6],
  ];
  for (const [kind, count] of expected) {
    if (corpus.resources.filter(record => record.kind === kind).length !== count) {
      throw new Error(`Expected exactly ${count} ${kind} entries`);
    }
  }
  const steps = corpus.resources.flatMap(record => record.kind === 'croc' ? [record.step] : []);
  if (new Set(steps).size !== 4 || !corpus.sources.some(source =>
    source.id === 'SRC-WORDBANK' && source.kind === 'missing')) {
    throw new Error('Missing CROC step or outstanding Wordbank entry');
  }
  return corpus;
}

// This release has no approved publication receipts. Populate this map only
// after rights review of an exact resource/source revision.
const releaseApprovals: ReadonlyMap<string, string> = new Map();

export function exportPublicCorpus(input: unknown): Corpus {
  const corpus = loadCorpus(input);
  for (const record of [...corpus.sources, ...corpus.resources]) {
    const receipt = releaseApprovals.get(`${record.id}@${record.version}`);
    if (record.publication.status !== 'authorized' || !receipt || record.publication.approvalRef !== receipt) {
      throw new Error(`Publication is not authorized: ${record.id}`);
    }
  }
  return corpus;
}
