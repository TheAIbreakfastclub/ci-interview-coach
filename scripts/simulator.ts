import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { stdin, stdout } from 'node:process';
import { loadPrivateCasePacks } from '../src/domain/casepack/validate.js';
import { loadTeacherCorpus } from '../src/domain/corpus/validate.js';
import { ProviderRegistry } from '../src/providers/registry.js';
import { TextSimulator } from '../src/session/text-simulator.js';

function localData(name: string): unknown {
  const path = resolve('private-sources', name);
  if (realpathSync(path) !== path) throw new Error('Private data must use the authorized local path');
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as unknown;
}

async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== '--private') {
    throw new Error('Launch with --private from the authorized development workspace.');
  }
  const corpus = loadTeacherCorpus(localData('corpus.v1.json'));
  const casePacks = loadPrivateCasePacks(localData('casepacks.v1.json'), corpus);
  const simulator = new TextSimulator({ source: 'private', corpus, casePacks }, new ProviderRegistry().resolve('deterministic'));
  const lines = createInterface({ input: stdin, crlfDelay: Infinity });
  const reader = lines[Symbol.asyncIterator]();
  async function ask(prompt: string) {
    stdout.write(prompt);
    const line = await reader.next();
    return line.done ? null : line.value.trim();
  }
  const affirmative = (value: string | null) => value?.toLowerCase() === 'y' || value?.toLowerCase() === 'yes';

  try {
    console.log('CI Interview Coach | Private text practice');
    console.log('Write your own English. The simulator recognises a limited set of phrases. No marks are assigned.');
    while (true) {
      const mode = await ask('\n1 First contact   2 Application follow-up   /quit\nScenario: ');
      if (mode === null || mode === '/quit') return;
      if (mode !== '1' && mode !== '2') continue;
      const scenario = mode === '1' ? 'S1' : 'S2';
      const choices = casePacks.packs.filter(casePack => casePack.scenario === scenario);
      const pick = await ask(`Practice case [1–${choices.length}, default 1]: `);
      if (pick === null) return;
      const casePack = choices[Number(pick || '1') - 1];
      if (!casePack) { console.log('Enter a listed case number.'); continue; }
      const seed = await ask('Replay seed [default practice]: ');
      if (seed === null) return;
      if (seed.length > 256) { console.log('Use a shorter seed.'); continue; }

      const { briefing } = simulator.start(casePack.id, seed || 'practice');
      if (!briefing) throw new Error('Missing briefing');
      const { company } = briefing;
      console.log(`\n${company.name} | ${company.sector} | ${company.size} | ${company.country}`);
      console.log(briefing.instruction);
      console.log('/end ends the call. /restart returns to scenario selection. /quit exits.');
      simulator.begin();
      let restart = false;
      while (simulator.snapshot().role) {
        const role = simulator.snapshot().role;
        const text = await ask(`You [${role} on the line]: `);
        if (text === null || text === '/quit') { simulator.cancel(); return; }
        if (text === '/restart') { simulator.cancel(); restart = true; break; }
        if (text === '/end') { simulator.finishCall(); break; }
        if (!text || text.length > 3000) { console.log('Enter a nonempty message of up to 3,000 characters.'); continue; }
        const reading = await simulator.submit(text);
        if (!reading) continue;
        let choice: 'confirm' | 'decline' | 'confirm-interview-response' = 'decline';
        if (reading.status === 'candidate') {
          const label = reading.candidate?.replaceAll('-', ' ') ?? '';
          const answer = await ask(`[Outside roleplay] Detected intent: ${label}${reading.field ? ' (' + reading.field + ')' : ''}. Confirm? [y/N] `);
          if (answer === null || answer === '/quit') { simulator.cancel(); return; }
          if (answer === '/restart') { simulator.cancel(); restart = true; break; }
          if (answer === '/end') { simulator.finishCall(); break; }
          if (affirmative(answer)) choice = 'confirm';
        } else if (reading.mayMarkInterviewResponse) {
          const answer = await ask('[Outside roleplay] Intent unclear. Mark your message as a response to the current question? [y/N] ');
          if (answer === null || answer === '/quit') { simulator.cancel(); return; }
          if (answer === '/restart') { simulator.cancel(); restart = true; break; }
          if (answer === '/end') { simulator.finishCall(); break; }
          if (affirmative(answer)) choice = 'confirm-interview-response';
        }
        const response = await simulator.resolve(reading.turnId, choice);
        if (response) console.log(`${response.role}: ${response.text}`);
      }
      if (restart) continue;

      const reflection = await ask('\nReflection: what would you keep or change? [Enter to skip] ');
      if (reflection === null || reflection === '/quit') { simulator.cancel(); return; }
      if (reflection === '/restart') { simulator.cancel(); continue; }
      const summary = simulator.reflect(reflection);
      console.log('\nSession summary (observations only)');
      console.log(`Turns: ${summary.studentTurns}; replies: ${summary.replies}; objections heard: ${summary.objectionsPresented}; interview questions heard: ${summary.interviewQuestionsPresented}.`);
      console.log(`Confirmed intents: ${summary.confirmed.length}; inferred readings: ${summary.inferred}; uncertain readings: ${summary.uncertain}.`);
      console.log(`Observed objectives: ${summary.achieved.length}; missed after an opportunity: ${summary.missedAfterOpportunity}; not observed: ${summary.notObserved}.`);
      if (summary.outcome) console.log(`Observed call outcome: ${summary.outcome.replaceAll('-', ' ')}.`);
      console.log(summary.reflectionCompleted ? 'Reflection completed.' : 'Reflection skipped.');
    }
  } finally {
    lines.close();
  }
}

await main();
