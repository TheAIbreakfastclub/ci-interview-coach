import type { ContactField, StudentIntent } from '../domain/harness/contracts.js';
import type { ConversationProvider, Recognition } from '../domain/harness/simulation.js';

const unknown = { status: 'unknown' } as const;

const contact = new Map<string, ContactField>([
  ['name', 'name'], ['email', 'email'], ['email address', 'email'],
  ['phone', 'phone'], ['phone number', 'phone'], ['telephone number', 'phone'],
]);

const contactRequest = /^(?:(?:could|may|can) i (?:have|get|ask for)|(?:could|can) you (?:give|tell) me|what is) (?:the recruitment contact's |the contact's |their |the )?(.+)$/;
const repeatRequest = /^(?:could|can) you (?:repeat|spell) (?:the )?(.+)$/;
const negation = /\b(?:not|never|no|cannot|[a-z]+n't)\b/;

type SimpleKind = Exclude<StudentIntent['kind'], 'request-contact' | 'repeat-contact' | 'read-back' | 'confirm-alternative'>;
const forms: [RegExp, SimpleKind][] = [
  [/^(?:i am|i'm) (?:calling|phoning) (?:about|to follow up on) (?:my |the |a )?(?:work )?placement(?: application)?$/, 'state-purpose'],
  [/^(?:(?:could|may|can) i speak to|please put me through to) (?:the )?(?:manager|recruitment manager)$/, 'request-manager'],
  [/^(?:have you received my (?:application|email)|could you check my application|i(?:'m| am) following up on my application)$/, 'follow-up'],
  [/^(?:is there another way to apply|can i apply online|what is the application website)$/, 'request-alternative'],
  [/^(?:i understand you (?:cannot|can't) share that information|i understand the manager is unavailable|i understand the restriction)$/, 'acknowledge-limit'],
  [/^(?:when (?:can|should) i call back|what should i do next|is there a next step)$/, 'request-next-step'],
  [/^i(?: will|'ll) (?:call back|resend (?:my|the) application|check back later)$/, 'confirm-next-step'],
  [/^(?:yes[,]? )?(?:i can answer a few questions|i(?:'d| would) be happy to answer your questions)$/, 'accept-interview'],
  [/^my answer is: .{2,240}$/, 'interview-response'],
  [/^(?:i understand the decision|i accept the decision)$/, 'acknowledge-refusal'],
  [/^(?:goodbye|thank you[, ]+goodbye|thanks[, ]+bye)$/, 'close'],
];

function simple(text: string): StudentIntent | undefined {
  for (const [pattern, kind] of forms) {
    if (pattern.test(text)) return { kind };
  }
  for (const [pattern, kind] of [[contactRequest, 'request-contact'], [repeatRequest, 'repeat-contact']] as const) {
    const term = pattern.exec(text)?.[1];
    const field = term && contact.get(term);
    if (field) return { kind, field };
  }
  const route = /^i(?: will|'ll) use (https:\/\/[a-z0-9-]+\.example\/apply|[a-z0-9.-]+@[a-z0-9-]+\.example)$/.exec(text)?.[1];
  if (route) return { kind: 'confirm-alternative', address: route };

  const details = /^(?:let me check|just to check): (.+)$/.exec(text)?.[1];
  if (!details) return;
  const fields: Partial<Record<ContactField, string>> = {};
  for (const part of details.split(/;\s*/)) {
    const item = /^(name|email|phone)\s*=\s*(.+)$/.exec(part);
    if (!item) return;
    const field = item[1] as ContactField;
    const value = item[2]?.trim();
    if (!value || fields[field]) return;
    const patterns = { name: /^[a-z]+(?:[ -][a-z]+)+$/, email: /^[a-z0-9.-]+@[a-z0-9-]+\.example$/,
      phone: /^\+?[0-9][0-9\s()-]{6,23}$/ };
    if (!patterns[field].test(value)) return;
    fields[field] = value;
  }
  return { kind: 'read-back', fields };
}

export function recognizeText(input: string): Recognition {
  const text = input.trim().toLowerCase().replaceAll('’', "'").replace(/\s+/g, ' ')
    .replace(/[.!?]+$/, '').replace(/^(?:hello|good morning)[,.]\s*/, '');
  // An explicit acknowledgement of a stated policy is the only negative form admitted.
  if (negation.test(text) && !/^i understand you (?:cannot|can't) share that information$/.test(text)) return unknown;
  const whole = simple(text);
  if (whole) return { status: 'candidate', intent: whole };

  const contactTerms = contactRequest.exec(text)?.[1]?.split(/\s+(?:and|or)\s+/);
  if (contactTerms && contactTerms.length > 1 && contactTerms.every(term => contact.has(term.replace(/^the /, '')))) {
    return { status: 'ambiguous', candidates: ['request-contact'] };
  }
  const parts = text.split(/\s+and\s+|\s*;\s*/);
  if (parts.length > 1 && parts.length <= 5) {
    const intents = parts.map(simple);
    if (intents.every(intent => intent !== undefined)) {
      return { status: 'ambiguous', candidates: [...new Set(intents.map(intent => intent?.kind)
        .filter(kind => kind !== undefined))] };
    }
  }
  return unknown;
}

export const deterministicProvider: ConversationProvider = {
  recognize(input) { return recognizeText(input.text); },
  propose({ role, reading, confirmedIntent, allowedActions }) {
    const interpretation = reading.status === 'candidate'
      ? { status: 'inferred' as const, intent: reading.intent.kind }
      : reading;
    return {
      role, interpretation,
      action: (confirmedIntent ? allowedActions[0] : undefined) ?? { kind: 'clarify' },
    };
  },
};
