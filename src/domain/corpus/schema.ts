import { z } from 'zod';

const version = z.string().regex(/^\d+\.\d+\.\d+$/);
const id = z.string().regex(/^[A-Z][A-Z0-9-]+$/);
const text = z.string().trim().min(1);
export const situationSchema = z.strictObject({
  scenario: z.enum(['S1', 'S2']),
  role: z.enum(['receptionist', 'manager']),
}).refine(({ scenario, role }) => scenario !== 'S1' || role === 'receptionist');
const publication = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('withheld') }),
  z.strictObject({ status: z.literal('authorized'), approvalRef: text }),
]);
const ref = z.strictObject({ sourceId: id, page: z.number().int().positive().optional() });
export const sourceSchema = z.strictObject({
  id, version, title: text,
  kind: z.enum(['document', 'teacher', 'project', 'missing']),
  pages: z.number().int().positive().optional(),
  locator: text.optional(),
  purpose: text,
  situations: z.array(situationSchema).min(1),
  constraints: z.array(text).min(1),
  publication,
});
const common = {
  id, version, purpose: text,
  origin: z.enum(['source-derived', 'teacher-requirement', 'original-extension']),
  sources: z.array(ref).min(1),
  situations: z.array(situationSchema).min(1),
  constraints: z.array(text).min(1),
  publication,
};
export const resourceSchema = z.discriminatedUnion('kind', [
  z.strictObject({ ...common, kind: z.literal('objection'), prompt: text }),
  z.strictObject({ ...common, kind: z.literal('interview-question'), prompt: text }),
  z.strictObject({
    ...common, kind: z.literal('response-strategy'), targetId: id, guidance: text,
    wording: z.literal('non-prescriptive'), use: z.literal('after-attempt'),
  }),
  z.strictObject({
    ...common, kind: z.literal('croc'), step: z.enum(['contact', 'reason', 'objective', 'conclusion']),
    guidance: text,
  }),
  z.strictObject({
    ...common, kind: z.literal('placement-context'), audience: z.literal('first-year BTS CI'),
    overseas: z.literal(true), preferredHost: z.literal('micro-enterprise or SME'),
    minWeeks: z.literal(9), maxWeeks: z.literal(10), managerInterview: z.literal('optional-in-S2'),
    firstContactFields: z.tuple([z.literal('name'), z.literal('email'), z.literal('telephone')]),
    followUpApproxDays: z.literal(10),
  }),
  z.strictObject({
    ...common, kind: z.literal('placement-activity'), activity: text,
    applicability: z.literal('possible-assignment'),
  }),
  z.strictObject({
    ...common, kind: z.literal('competency'), competency: text,
    attainment: z.literal('to-develop'), learnerEvidenceRequiredForClaim: z.literal(true),
  }),
  z.strictObject({
    ...common, kind: z.literal('institutional'), topic: z.enum([
      'location-change', 'teacher-supervision', 'host-supervision',
      'exam-report', 'exam-documents', 'completion-certificate',
    ]),
    force: z.enum(['required-in-2022-document', 'arrangement-in-2022-document']),
    currency: z.literal('school-confirmation-required'),
    action: z.enum([
      'amend-agreement-on-location-change', 'teacher-available-on-request',
      'host-guides-and-supports-assessment', 'prepare-exam-report',
      'bring-relevant-exam-documents', 'host-certificate-for-exam-registration',
    ]),
  }),
  z.strictObject({ ...common, kind: z.literal('communication-rule'), guidance: text }),
]);
export const corpusSchema = z.strictObject({
  version,
  sources: z.array(sourceSchema),
  resources: z.array(resourceSchema),
});
export type Situation = z.infer<typeof situationSchema>;
export type CorpusSource = z.infer<typeof sourceSchema>;
export type PedagogicalResource = z.infer<typeof resourceSchema>;
export type Corpus = z.infer<typeof corpusSchema>;
