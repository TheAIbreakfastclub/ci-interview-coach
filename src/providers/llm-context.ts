import type { ModelContext, ModelPhase } from '../domain/harness/llm.js';
import type { InteractionInput, ProposalInput } from '../domain/harness/simulation.js';

function phaseOf(input: InteractionInput): ModelPhase | undefined {
  switch (input.phase) {
    case 'RECEPTIONIST': return 'reception';
    case 'MANAGER': return 'manager';
    case 'INTERVIEW': return 'interview';
    default: return;
  }
}

export function recognitionContext(input: InteractionInput): ModelContext | undefined {
  const phase = phaseOf(input);
  const text = input.text.trim().replaceAll('’', "'");
  // Leave unsupported compounds, negation, hedges and oversized input to abstention.
  if (!phase || !text || [...text].length > 480 ||
      /\b(?:and|or|but|not|never|no|cannot|maybe|perhaps|[a-z]+n't)\b|[;\r\n]/i.test(text)) return;
  const utterance = text
    .replace(/(?:https?:\/\/|www\.)[^\s]+/gi, '[link]')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[email]')
    .replace(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.example\b/gi, '[domain]')
    .replace(/\+?\d[\d ().-]{5,}\d/g, '[number]')
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    .trim();
  if (!/[a-z]/i.test(utterance.replace(/\[(?:link|email|domain|number)\]/g, ''))) return;
  return { task: 'recognize', phase, utterance };
}

export function replyContext(input: ProposalInput): ModelContext | undefined {
  const phase = phaseOf(input);
  if (!phase || !input.confirmedIntent || !input.allowedActions.length) return;
  const choices = input.allowedActions.filter(action => !('id' in action)).slice(0, 12);
  return choices.length ? { task: 'reply', phase, intent: input.confirmedIntent.kind, choices: structuredClone(choices) } : undefined;
}
