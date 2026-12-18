import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const referenceSchema = z
  .object({
    id: z.string().min(2),
    title: z.string().min(3),
    source_type: z.enum([
      'rfc',
      'ietf-draft',
      'paper',
      'book-chapter',
      'engineering-blog',
      'official-spec',
    ]),
    normative_status: z.enum([
      'standard',
      'draft',
      'informational',
      'historical',
      'non-normative',
    ]),
    citation: z.string().min(3),
    url: z.string().url().optional(),
  })
  .superRefine((ref, ctx) => {
    if (ref.source_type === 'ietf-draft' && ref.normative_status !== 'draft') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'ietf-draft debe tener normative_status="draft"',
      });
    }
    if (ref.source_type === 'rfc' && ref.normative_status === 'draft') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'rfc no puede tener normative_status="draft"',
      });
    }
  });

const challengeSchema = z
  .object({
    challenge_id: z.string().regex(/^CH-M0[1-6]-(PM|ADR)[1-9]\d*$/),
    type: z.enum(['post-mortem', 'adr']),
    title: z.string().min(5),
    scenario: z.string().min(10),
    incident_id: z
      .string()
      .regex(/^INC-[A-Z0-9-]+$/)
      .optional(),
    deliverables: z.array(z.string().min(3)).min(1),
  })
  .superRefine((ch, ctx) => {
    if (ch.type === 'post-mortem' && !ch.incident_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Los retos post-mortem requieren incident_id',
      });
    }
  });

const modules = defineCollection({
  loader: glob({ pattern: 'M0[1-6].mdx', base: './content/modules' }),
  schema: z.object({
    module_id: z.string().regex(/^M0[1-6]$/),
    title: z.string().min(5),
    goal: z.string().min(15),
    status: z.enum(['draft', 'review', 'published']),
    scope_boundaries: z.object({
      in_scope: z.array(z.string().min(3)).min(1),
      out_of_scope: z.array(z.string().min(3)).min(1),
    }),
    axes: z
      .array(
        z.object({
          axis_id: z.string().regex(/^M0[1-6]-A[1-9]\d*$/),
          title: z.string().min(3),
          level_1: z.string().min(5),
          level_2: z.string().min(5),
          level_3: z.string().min(5),
        })
      )
      .min(1),
    tradeoff_cards: z
      .array(
        z.object({
          card_id: z.string().regex(/^TO-M0[1-6]-(0[1-9]|[1-9]\d)$/),
          title: z.string().min(3),
          decision: z.string().min(5),
          options: z.array(z.string().min(2)).min(2),
          gains: z.array(z.string().min(3)).min(1),
          costs: z.array(z.string().min(3)).min(1),
          when_to_choose: z.string().min(5),
        })
      )
      .min(1),
    challenges: z.array(challengeSchema).min(1),
    incidents: z.array(z.string().regex(/^INC-[A-Z0-9-]+$/)).optional(),
    references: z.array(referenceSchema).min(1),
  }),
});

export const collections = { modules };
