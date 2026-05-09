insert into public.fallback_topics (pillar, topic, angle) values
  ('AI automation', 'Why most AI automation fails without clean workflows', 'Workflow clarity before automation'),
  ('Data engineering', 'How data pipelines turn scattered data into decisions', 'Data structure creates business value'),
  ('Business productivity', 'The difference between using AI tools and building AI workflows', 'Tools vs systems'),
  ('Dashboards', 'Why dashboards should track decisions, not just metrics', 'KPI tracking with business context'),
  ('Build in public', 'What building small automation systems teaches about product thinking', 'Small systems reveal big workflow problems')
on conflict do nothing;

