import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { CallCasePack, CaseTransition, CaseVariant } from '../src/domain/casepack/schema.js';
import { loadPrivateCasePacks, selectCaseVariant } from '../src/domain/casepack/validate.js';
import { loadTeacherCorpus } from '../src/domain/corpus/validate.js';
import type { StudentIntent } from '../src/domain/harness/contracts.js';
import type { ConfirmationChoice, Recognition } from '../src/domain/harness/simulation.js';
import { deterministicProvider, recognizeText } from '../src/providers/deterministic.js';
import { TextSimulator } from '../src/session/text-simulator.js';

const packsPath = 'private-sources/casepacks.v1.json';
const corpusPath = 'private-sources/corpus.v1.json';
const privateOptions = {
  skip: (!existsSync(packsPath) || !existsSync(corpusPath)) && process.env.CI_COACH_REQUIRE_PRIVATE_CASEPACKS !== '1'
    ? 'Private CasePacks and corpus are excluded from public CI'
    : false,
};
function read(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as unknown;
}
function engineering() {
  return new TextSimulator({ source: 'engineering', casePacks: read('tests/fixtures/casepacks.json') }, deterministicProvider);
}
async function say(simulator: TextSimulator, text: string, choice: ConfirmationChoice = 'confirm') {
  const reading = await simulator.submit(text);
  assert.ok(reading);
  const response = await simulator.resolve(reading.turnId, choice);
  assert.ok(response);
  return { reading, response };
}

test('measures bounded recognition with positive, negative and ambiguous labels', t => {
  const labels = read('tests/fixtures/intent-labels.json') as {
    id: string; text: string; label: StudentIntent['kind'] | 'unknown' | 'ambiguous';
  }[];
  let truePositive = 0;
  let falsePositive = 0;
  let falseNegative = 0;
  let clarify = 0;
  let ambiguityMisses = 0;
  const misses: string[] = [];
  for (const { id, text, label } of labels) {
    const reading = recognizeText(text);
    const expectedIntent = label !== 'unknown' && label !== 'ambiguous';
    if (reading.status === 'candidate') {
      if (reading.intent.kind === label) truePositive++;
      else falsePositive++;
    } else clarify++;
    if (expectedIntent && (reading.status !== 'candidate' || reading.intent.kind !== label)) {
      falseNegative++;
      misses.push(id);
    }
    if (label === 'ambiguous' && reading.status !== 'ambiguous') ambiguityMisses++;
  }
  assert.equal(labels.length, 54);
  assert.equal(truePositive, 29);
  assert.equal(falsePositive, 0);
  assert.equal(falseNegative, 7);
  assert.equal(clarify, 25);
  assert.equal(ambiguityMisses, 1);
  t.diagnostic(JSON.stringify({ total: labels.length, truePositive, falsePositive, falseNegative,
    clarify, ambiguityMisses, misses }));
});

function paths(pack: CallCasePack, variant: CaseVariant): CaseTransition[][] {
  const enabled = pack.transitions.filter(edge => edge.when === 'always' || variant.interviewQuestions.length);
  function visit(stage: CaseTransition['from']): CaseTransition[][] {
    if (stage === 'closed') return [[]];
    return enabled.filter(edge => edge.from === stage)
      .flatMap(edge => visit(edge.to).map(tail => [edge, ...tail]));
  }
  return visit('reception');
}

function seedFor(pack: CallCasePack, variant: CaseVariant) {
  for (let i = 0; i < 2048; i++) {
    const seed = `J5-path-${i}`;
    if (selectCaseVariant(pack, seed).id === variant.id) return seed;
  }
  throw new Error('Unreachable seed');
}

async function play(simulator: TextSimulator, pack: CallCasePack, variant: CaseVariant, edge: CaseTransition) {
  const utter = async (text: string) => {
    const result = await say(simulator, text);
    assert.equal(result.reading.status, 'candidate', text);
    return result.response;
  };
  switch (edge.event) {
    case 'verify-contact':
    case 'verify-partial': {
      const pairs: string[] = [];
      for (const [field, spoken, value] of [
        ['name', 'name', pack.hidden.manager.name],
        ['email', 'email address', pack.hidden.contact.email],
        ['phone', 'telephone number', pack.hidden.contact.phone],
      ] as const) {
        if (pack.hidden.contact.disclosure[field] !== 'on-request') continue;
        const response = await utter(`Could I have the ${spoken}?`);
        assert.equal(response.action.kind, 'disclose-contact');
        assert.ok(response.text.includes(value));
        pairs.push(`${field}=${value}`);
      }
      await utter('Let me check: ' + pairs.join('; ') + '.');
      break;
    }
    case 'use-alternative': {
      await utter('Could I have the phone number?');
      assert.ok(pack.hidden.contact.alternative);
      const offer = await utter('Is there another way to apply?');
      assert.ok(offer.text.includes(pack.hidden.contact.alternative.address));
      await utter('I will use ' + pack.hidden.contact.alternative.address + '.');
      break;
    }
    case 'acknowledge-no-disclosure':
      await utter('Could I have the phone number?');
      await utter('I understand you cannot share that information.');
      break;
    case 'agree-callback':
    case 'acknowledge-unavailable':
      await utter('Could I speak to the manager?');
      if (edge.event === 'agree-callback') {
        await utter('When should I call back?');
        await utter('I will call back.');
      } else await utter('I understand the manager is unavailable.');
      break;
    case 'transfer':
      await utter('Please put me through to the recruitment manager.');
      assert.equal(simulator.snapshot().role, 'manager');
      if (variant.objectionId) {
        const response = await utter('Have you received my application?');
        assert.equal(response.action.kind, 'present-objection');
      }
      break;
    case 'agree-next-step':
      await utter('What should I do next?');
      await utter(pack.hidden.applicationStatus === 'not-found'
        ? 'I will resend my application.' : 'I will check back later.');
      break;
    case 'invite-interview':
      assert.equal((await utter('Could you check my application?')).action.kind, 'offer-interview');
      await utter("Yes, I'd be happy to answer your questions.");
      assert.equal(simulator.snapshot().state, 'INTERVIEW');
      break;
    case 'complete-interview':
      for (const _id of variant.interviewQuestions) {
        const answer = await say(simulator, 'I worked Saturdays at a local library.', 'confirm-interview-response');
        assert.equal(answer.reading.status, 'unknown');
      }
      break;
    case 'accept-refusal':
      await utter('I understand the decision.');
      break;
  }
}

test('completes real text-provider routes across all authored variants and their terminal paths', privateOptions, async t => {
  const corpus = loadTeacherCorpus(read(corpusPath));
  const casePacks = loadPrivateCasePacks(read(packsPath), corpus);
  const simulator = new TextSimulator({ source: 'private', corpus, casePacks }, deterministicProvider);
  let routes = 0;
  let variants = 0;
  let objections = 0;
  let questions = 0;
  for (const pack of casePacks.packs) {
    for (const variant of pack.variants) {
      variants++;
      for (const route of paths(pack, variant)) {
        const snapshot = simulator.start(pack.id, seedFor(pack, variant));
        assert.deepEqual(Object.keys(snapshot.briefing?.company ?? {}).sort(), ['country', 'name', 'sector', 'size']);
        assert.doesNotMatch(JSON.stringify(snapshot), /variant|applicationStatus|objectionId|interviewQuestions|9600/);
        simulator.begin();
        await say(simulator, pack.scenario === 'S1'
          ? 'I am calling about a work placement.' : "I'm phoning about my placement application.");
        for (const edge of route) await play(simulator, pack, variant, edge);
        const summary = simulator.reflect('I would leave more time to check what I heard.');
        assert.equal(summary.outcome, route.at(-1)?.outcome, pack.id);
        assert.equal(summary.state, 'COMPLETED');
        assert.ok(summary.achieved.every(goal => goal.evidenceId.startsWith(snapshot.sessionId + ':e')));
        assert.ok(summary.confirmed.every(item => item.turnId.startsWith(snapshot.sessionId + ':t')));
        assert.ok(!JSON.stringify(summary).includes(variant.objectionId ?? 'no selected objection'));
        assert.equal(summary.reflectionCompleted, true);
        assert.equal(summary.objectiveOutcomes.filter(item => item.status === 'achieved').length, summary.achieved.length);
        assert.ok(summary.objectiveOutcomes.every(item => !item.evidenceId ||
          item.evidenceId.startsWith(snapshot.sessionId + ':e')));
        assert.equal(Boolean(summary.exercise),
          summary.objectionsPresented + summary.interviewQuestionsPresented > 0);
        if (summary.exercise) {
          assert.ok(summary.exercise.prompt.trim());
          assert.ok(summary.exercise.evidenceId.startsWith(snapshot.sessionId + ':e'));
          assert.ok(!summary.exercise.priorAttempt ||
            summary.exercise.priorAttempt.evidenceId.startsWith(snapshot.sessionId + ':e'));
        }
        routes++;
        objections += summary.objectionsPresented;
        questions += summary.interviewQuestionsPresented;
      }
    }
  }
  assert.equal(variants, 38);
  assert.equal(routes, 52);
  assert.ok(objections >= 34 && questions >= 12);
  t.diagnostic(JSON.stringify({ variants, routes, objections, questions }));
});

test('withholds actions for negation, multiple requests, refused confirmation and wrong read-back', async () => {
  const simulator = engineering();
  simulator.start('ENG-CONTACT', 'negative');
  simulator.begin();
  await say(simulator, 'I am calling about a work placement.');
  const denied = await say(simulator, 'Could I have the phone number?', 'decline');
  assert.equal(denied.response.action.kind, 'clarify');
  await say(simulator, 'I am calling about a work placement.');
  const multiple = await say(simulator, 'Could I have the name and the email address?');
  assert.equal(multiple.reading.status, 'ambiguous');
  assert.equal(multiple.response.action.kind, 'clarify');
  await say(simulator, 'I am calling about a work placement.');
  const negative = await say(simulator, 'I do not want the phone number.');
  assert.equal(negative.reading.status, 'unknown');
  assert.equal(negative.response.action.kind, 'clarify');
  await say(simulator, 'I am calling about a work placement.');
  const wrong = await say(simulator, 'Let me check: name=Mist Vale; phone=01632 960000.');
  assert.equal(wrong.response.action.kind, 'clarify');
  simulator.finishCall();
  const summary = simulator.reflect('');
  assert.ok(!summary.achieved.some(item => item.criterion === 'verify-contact'));
  assert.ok(summary.uncertain >= 2 && summary.inferred > 0);
});

test('restart isolates attempts, rejects stale results and supports deterministic replay', async () => {
  let completeRecognition: ((value: Recognition) => void) | undefined;
  const simulator = new TextSimulator({ source: 'engineering', casePacks: read('tests/fixtures/casepacks.json') }, {
    ...deterministicProvider,
    recognize: () => new Promise<Recognition>(resolve => { completeRecognition = resolve; }),
  });
  const first = simulator.start('ENG-CONTACT', 'restart');
  simulator.begin();
  const pending = simulator.submit('I am calling about a work placement.');
  assert.ok(completeRecognition);
  simulator.cancel();
  assert.equal(simulator.summary().state, 'ABORTED');
  const second = simulator.start('ENG-FOLLOWUP', 'restart');
  assert.notEqual(first.sessionId, second.sessionId);
  completeRecognition({ status: 'candidate', intent: { kind: 'state-purpose' } });
  assert.equal(await pending, null);
  assert.equal(await simulator.resolve(first.sessionId + ':t1', 'confirm'), null);
  assert.equal(simulator.snapshot().state, 'BRIEFING');
  simulator.begin();
  const interrupted = simulator.submit('Could I speak to the manager?');
  simulator.finishCall();
  assert.ok(completeRecognition);
  completeRecognition({ status: 'candidate', intent: { kind: 'request-manager' } });
  assert.equal(await interrupted, null);
  const ended = simulator.reflect('');
  assert.equal(ended.replies, 0);
  assert.equal(ended.confirmed.length, 0);

  async function replay() {
    const instance = engineering();
    instance.start('ENG-FOLLOWUP', 'same');
    instance.begin();
    const first = await say(instance, "I'm phoning about my placement application.");
    const second = await say(instance, 'Could I speak to the manager?');
    await say(instance, 'What should I do next?');
    await say(instance, 'I will check back later.');
    return { first, second, summary: instance.reflect('') };
  }
  assert.deepEqual(await replay(), await replay());
});
