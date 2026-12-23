// Knowledge base sections, in page order. A post joins one through `topic` in its frontmatter.
export const topics = [
  { id: 'home-lab', title: 'Home lab', desc: 'Networking, DNS, dashboards and running services at home.' },
  { id: 'servers', title: 'Servers', desc: 'Setting up, hardening and measuring a VPS.' },
  { id: 'ai', title: 'AI and agents', desc: 'Local models, coding agents and the content team behind this site.' },
  { id: 'web', title: 'Web and CI', desc: 'How this site is built, released and deployed.' },
] as const;

export const topicIds = topics.map((topic) => topic.id) as [TopicId, ...TopicId[]];
export type TopicId = (typeof topics)[number]['id'];
