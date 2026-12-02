import type { Corpus, PedagogicalResource } from '../corpus/schema.js';
import { casePackSetSchema } from './schema.js';
import type { CallCasePack, CasePackSet, CaseTransition, CaseVariant } from './schema.js';

type Event = CaseTransition['event'];
type Criterion = CallCasePack['objectives'][number]['criterion'];
type Family = CallCasePack['family'];
type Hidden = CallCasePack['hidden'];
type Alternative = NonNullable<Hidden['contact']['alternative']>['kind'];

function closing(from: CaseTransition['from'], outcome: NonNullable<CaseTransition['outcome']>,
  evidence: Criterion, when: CaseTransition['when'] = 'always'): Omit<CaseTransition, 'event'> {
  const observes: Criterion[] = from === 'reception' ? ['state-purpose'] : [];
  observes.push(evidence, 'close-professionally');
  return { from, to: 'closed', when, observes, outcome };
}

const edges: Record<Event, Omit<CaseTransition, 'event'>> = {
  'verify-contact': closing('reception', 'verified-contact', 'verify-contact'),
  'use-alternative': closing('reception', 'approved-channel', 'identify-approved-channel'),
  'verify-partial': closing('reception', 'partial-contact', 'verify-partial-contact'),
  'acknowledge-no-disclosure': closing('reception', 'no-disclosure', 'acknowledge-limit'),
  'agree-callback': closing('reception', 'callback-agreed', 'agree-next-step'),
  'acknowledge-unavailable': closing('reception', 'manager-unavailable', 'acknowledge-limit'),
  'transfer': { from: 'reception', to: 'manager', when: 'always', observes: ['state-purpose'] },
  'agree-next-step': closing('manager', 'next-step-agreed', 'agree-next-step'),
  'invite-interview': { from: 'manager', to: 'interview', when: 'interview-enabled', observes: [] },
  'complete-interview': closing('interview', 'interview-completed', 'respond-to-interview', 'interview-enabled'),
  'accept-refusal': closing('manager', 'respectful-refusal', 'respect-refusal'),
};
type Rule = {
  scenario: CallCasePack['scenario'];
  access: Hidden['managerAccess'];
  status: Hidden['applicationStatus'];
  disclosure: string;
  channel: Alternative | null;
  events: readonly Event[];
  objections: readonly (string | null)[];
};
const rules = {
  'cooperative': {
    scenario: 'S1', access: 'not-applicable', status: 'not-applicable', disclosure: '111',
    channel: null, events: ['verify-contact'], objections: [null],
  },
  'restricted-contact': {
    scenario: 'S1', access: 'not-applicable', status: 'not-applicable', disclosure: '000',
    channel: 'generic-email', events: ['use-alternative', 'acknowledge-no-disclosure'], objections: ['O01'],
  },
  'website-only': {
    scenario: 'S1', access: 'not-applicable', status: 'not-applicable', disclosure: '000',
    channel: 'website', events: ['use-alternative', 'acknowledge-no-disclosure'], objections: ['O02'],
  },
  'partial-contact': {
    scenario: 'S1', access: 'not-applicable', status: 'not-applicable', disclosure: '110',
    channel: null, events: ['verify-partial', 'acknowledge-no-disclosure'], objections: [null],
  },
  'manager-unavailable': {
    scenario: 'S2', access: 'unavailable', status: 'unknown', disclosure: '000',
    channel: null, events: ['agree-callback', 'acknowledge-unavailable'], objections: ['O03', 'O04', 'O05', 'O06', 'O07'],
  },
  'application-missing': {
    scenario: 'S2', access: 'available', status: 'not-found', disclosure: '000',
    channel: null, events: ['transfer', 'agree-next-step'], objections: ['O08', 'O09', 'O10'],
  },
  'under-review': {
    scenario: 'S2', access: 'available', status: 'under-review', disclosure: '000',
    channel: null, events: ['transfer', 'agree-next-step'], objections: ['O11', 'O12', 'O13'],
  },
  'optional-interview': {
    scenario: 'S2', access: 'available', status: 'under-review', disclosure: '000',
    channel: null, events: ['transfer', 'agree-next-step', 'invite-interview', 'complete-interview'],
    objections: ['O22', 'O23', 'O24', 'O25', 'O26', null],
  },
  'reluctant-host': {
    scenario: 'S2', access: 'available', status: 'under-review', disclosure: '000',
    channel: null, events: ['transfer', 'agree-next-step'],
    objections: ['O17', 'O19', 'O20', 'O27', 'O28', 'O29', 'O30', 'O31', 'O32', 'O33', 'O34'],
  },
  'definitive-refusal': {
    scenario: 'S2', access: 'available', status: 'rejected', disclosure: '000',
    channel: null, events: ['transfer', 'accept-refusal'], objections: ['O14', 'O15', 'O16', 'O18', 'O21'],
  },
} satisfies Record<Family, Rule>;

const sorted = (values: readonly string[]) => [...values].sort().join(',');

export function studentBriefing(pack: CallCasePack) {
  const { name, sector, size, country } = pack.company;
  const task = pack.briefing.task;
  const instruction = task === 'first-contact'
    ? 'Call the company and ask how to reach the placement recruitment contact.'
    : 'Call the company to follow up on the placement application you sent about ten days ago.';
  return { task, instruction, company: { name, sector, size, country } };
}

export function selectCaseVariant(pack: CallCasePack, seed: string): CaseVariant {
  let hash = 2166136261;
  const key = JSON.stringify([pack.id, pack.version, seed]);
  for (let i = 0; i < key.length; i++) {
    hash = Math.imul(hash ^ key.charCodeAt(i), 16777619) >>> 0;
  }
  const variant = pack.variants[hash % pack.variants.length];
  if (!variant) throw new Error('No validated case variant');
  return variant;
}

function checkPaths(pack: CallCasePack, variant: CaseVariant) {
  const active = pack.transitions.filter(edge => edge.when === 'always' || variant.interviewQuestions.length > 0);
  const mandatory = pack.objectives.filter(item => item.mandatory).map(item => item.criterion);
  const traversed = new Set<Event>();
  function visit(stage: CaseTransition['from'], observed: ReadonlySet<Criterion>, ancestry: ReadonlySet<string>) {
    if (stage === 'closed') {
      if (mandatory.some(criterion => !observed.has(criterion))) {
        throw new Error(`Mandatory objective unreachable on a closing branch: ${pack.id}`);
      }
      return;
    }
    const outgoing = active.filter(edge => edge.from === stage);
    if (!outgoing.length || ancestry.has(stage)) throw new Error(`Dead end or cycle: ${pack.id}`);
    for (const edge of outgoing) {
      traversed.add(edge.event);
      visit(edge.to, new Set([...observed, ...edge.observes]), new Set([...ancestry, stage]));
    }
  }
  visit('reception', new Set(), new Set());
  if (traversed.size !== active.length) throw new Error(`Unreachable transition: ${pack.id}`);
}

function checkReference(record: PedagogicalResource | undefined, kind: 'objection' | 'interview-question',
  pack: CallCasePack, role: 'receptionist' | 'manager') {
  if (record?.kind !== kind || !record.situations.some(scope => scope.scenario === pack.scenario && scope.role === role)) {
    throw new Error(`Missing or role-incompatible corpus reference: ${pack.id}`);
  }
}

function checkPack(pack: CallCasePack, corpus: Corpus | undefined) {
  const fail = (reason: string): never => { throw new Error(`${reason}: ${pack.id}`); };
  const rule: Rule = rules[pack.family];
  const { contact, receptionist, manager } = pack.hidden;
  const disclosure = [contact.disclosure.name, contact.disclosure.email, contact.disclosure.phone]
    .map(value => value === 'on-request' ? '1' : '0').join('');
  if (pack.scenario !== rule.scenario ||
      pack.briefing.task !== (pack.scenario === 'S1' ? 'first-contact' : 'application-follow-up') ||
      pack.hidden.managerAccess !== rule.access || pack.hidden.applicationStatus !== rule.status ||
      disclosure !== rule.disclosure || (contact.alternative?.kind ?? null) !== rule.channel) {
    fail('Contradictory scenario facts');
  }
  const publicCompany = pack.company.name.toLowerCase();
  if (receptionist.name === manager.name || [receptionist, manager].some(actor =>
      publicCompany.includes(actor.name.toLowerCase())) ||
      !contact.email.endsWith('@' + pack.company.domain) ||
      contact.alternative?.address === contact.email ||
      (contact.alternative?.kind === 'generic-email' && !contact.alternative.address.endsWith('@' + pack.company.domain)) ||
      (contact.alternative?.kind === 'website' && contact.alternative.address !== `https://${pack.company.domain}/apply`)) {
    fail('Inconsistent fictional company or concealed contact');
  }

  if (sorted(pack.transitions.map(edge => edge.event)) !== sorted(rule.events)) fail('Invalid branch set');
  for (const edge of pack.transitions) {
    const expected = edges[edge.event];
    if (edge.from !== expected.from || edge.to !== expected.to || edge.when !== expected.when ||
        edge.outcome !== expected.outcome || sorted(edge.observes) !== sorted(expected.observes)) {
      fail('Invalid transition or observable evidence');
    }
  }
  const outcomes = pack.transitions.flatMap(edge => edge.outcome ? [edge.outcome] : []);
  const alternatives = outcomes.filter(outcome => outcome !== 'verified-contact');
  if (sorted(pack.alternativeOutcomes) !== sorted(alternatives)) fail('Incorrect alternative outcomes');
  const possible = new Set(pack.transitions.flatMap(edge => edge.observes));
  if (sorted(pack.objectives.map(objective => objective.criterion)) !== sorted([...possible]) ||
      !pack.objectives.some(item => item.criterion === 'state-purpose' && item.mandatory) ||
      !pack.objectives.some(item => item.criterion === 'close-professionally' && item.mandatory)) {
    fail('Missing or unreachable observable objective');
  }
  if (new Set(pack.variants.map(item => item.id)).size !== pack.variants.length) fail('Duplicate variant ID');
  const data = new Map(corpus?.resources.map(item => [item.id, item]));
  const sourceData = new Map(corpus?.sources.map(item => [item.id, item]));
  if (pack.publication === 'withheld' && (!pack.id.startsWith(pack.scenario + '-') ||
      !pack.sources.some(ref => ref.sourceId === 'SRC-TEACHER'))) fail('Private pack provenance is missing');
  if (pack.publication === 'engineering-fixture' && (!pack.id.startsWith('ENG-') || pack.sources.length)) {
    fail('Engineering fixture must be independent of private sources');
  }
  for (const ref of pack.sources) {
    const source = sourceData.get(ref.sourceId);
    if (!source || source.kind === 'missing' || !source.situations.some(scope => scope.scenario === pack.scenario) ||
        (source.pages === undefined ? ref.page !== undefined : !ref.page || ref.page > source.pages)) {
      fail('Invalid source reference');
    }
  }
  for (const variant of pack.variants) {
    const validObjection = pack.publication === 'engineering-fixture'
      ? variant.objectionId === null
      : rule.objections.includes(variant.objectionId);
    if (!validObjection ||
        (pack.publication === 'engineering-fixture' && variant.interviewQuestions.length) ||
        (pack.family !== 'optional-interview' && variant.interviewQuestions.length) ||
        new Set(variant.interviewQuestions).size !== variant.interviewQuestions.length) {
      fail('Incompatible variant facts or references');
    }
    if (variant.objectionId) {
      const role = pack.scenario === 'S1' || rule.access === 'unavailable' ? 'receptionist' : 'manager';
      checkReference(data.get(variant.objectionId), 'objection', pack, role);
    }
    for (const id of variant.interviewQuestions) checkReference(data.get(id), 'interview-question', pack, 'manager');
    checkPaths(pack, variant);
  }
  if (pack.family === 'optional-interview' && (!pack.variants.some(item => item.interviewQuestions.length) ||
      !pack.variants.some(item => !item.interviewQuestions.length))) {
    fail('Interview needs both enabled and disabled variants');
  }
}

function assertUnique(packs: CallCasePack[]) {
  for (const values of [
    packs.map(pack => pack.id), packs.map(pack => pack.company.domain),
    packs.map(pack => pack.hidden.contact.phone),
  ]) {
    if (new Set(values).size !== values.length) throw new Error('Duplicate CasePack identity or contact');
  }
}

export function caseCoverage(packs: readonly CallCasePack[]): ReadonlyMap<string, readonly string[]> {
  const entries = new Map<string, Set<string>>();
  for (const pack of packs) {
    for (const variant of pack.variants) {
      for (const id of [...(variant.objectionId ? [variant.objectionId] : []), ...variant.interviewQuestions]) {
        const holders = entries.get(id) ?? new Set<string>();
        holders.add(pack.id);
        entries.set(id, holders);
      }
    }
  }
  return new Map([...entries].map(([id, holders]) => [id, [...holders].sort()]));
}

export function loadPrivateCasePacks(input: unknown, corpus: Corpus): CasePackSet {
  const set = casePackSetSchema.parse(input);
  assertUnique(set.packs);
  const totals = { S1: 0, S2: 0 };
  for (const pack of set.packs) {
    if (pack.publication !== 'withheld') throw new Error('Expected only withheld pedagogical packs');
    totals[pack.scenario]++;
    checkPack(pack, corpus);
  }
  if (totals.S1 !== 4 || totals.S2 !== 6 || new Set(set.packs.map(pack => pack.family)).size !== 10) {
    throw new Error('Expected four S1 and six S2 packs with distinct families');
  }
  const coverage = caseCoverage(set.packs);
  const required = corpus.resources.filter(record => record.kind === 'objection' || record.kind === 'interview-question');
  if (required.length !== 46 || required.some(record => !coverage.has(record.id))) {
    throw new Error('Incomplete objection and interview coverage');
  }
  return set;
}

export function loadEngineeringCasePacks(input: unknown): CasePackSet {
  const set = casePackSetSchema.parse(input);
  assertUnique(set.packs);
  for (const pack of set.packs) {
    if (pack.publication !== 'engineering-fixture') throw new Error('Expected an engineering-only fixture');
    checkPack(pack, undefined);
  }
  return set;
}

export function exportPublicCasePacks(input: unknown): never {
  casePackSetSchema.parse(input);
  throw new Error('No CasePack publication is authorized');
}
