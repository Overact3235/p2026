import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { topicIds } from './data/topics';

const blog = defineCollection({
  loader: glob({ pattern: '**/[^_]*.{md,mdx}', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
    project: z.string().optional(), // link to a project/subdomain
    topic: z.enum(topicIds).optional(), // lists the post in the knowledge base
  }),
});

const projects = defineCollection({
  loader: glob({ pattern: '**/[^_]*.{md,mdx}', base: './src/content/projects' }),
  schema: z.object({
    name: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    status: z.enum(['shipped', 'building', 'archived']),
    draft: z.boolean().default(false),
    featured: z.boolean().default(false),
    metric: z.string().optional(),
    stack: z.array(z.string()).optional(),
    link: z.string().optional(),
    repo: z.string().optional(),
  }),
});

// Things I'm looking at or about to build. Public wording only.
const planned = defineCollection({
  loader: file('./src/content/planned.json'),
  schema: z.object({
    name: z.string(),
    why: z.string(),
    status: z.enum(['trying', 'planned', 'exploring', 'adopted']),
    order: z.number(),
    post: z.string().optional(), // slug of a post about it
  }),
});

export const collections = { blog, projects, planned };
