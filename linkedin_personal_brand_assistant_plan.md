# LinkedIn Personal Brand Assistant

## 1. Project Overview

The **LinkedIn Personal Brand Assistant** is an automation system designed to help Nader Ben Salah stay consistently active on LinkedIn while building a focused personal brand around:

> **AI automation + data engineering for business productivity**

The assistant generates LinkedIn post drafts based on real activity first, then fallback technical or business topics if no recent activity is available.

The system does **not** auto-publish to LinkedIn in the MVP. Instead, it sends a reminder with a high-quality draft that can be reviewed, edited, and posted manually.

---

## 2. Core Goal

The goal is to create a lightweight personal-brand automation that:

1. Collects manual updates from the user.
2. Checks whether there is a recent meaningful activity worth posting about.
3. Generates LinkedIn post drafts aligned with the user's positioning.
4. Sends scheduled reminders based on a good posting cadence.
5. Falls back to strategic content topics when no recent activity exists.
6. Stores all ideas, drafts, and logs in a structured database.

---

## 3. Brand Positioning

The assistant should generate content around this positioning:

> Nader helps businesses improve productivity by combining AI automation and data engineering.

Core themes:

- AI automation for business productivity
- Workflow automation
- n8n and automation systems
- AI assistants
- Data engineering
- ETL pipelines
- Dashboards and KPI tracking
- Business intelligence
- Practical AI use cases for SMEs
- Founder/product lessons from Carthaplay
- Build-in-public technical lessons

Tone:

- Practical
- Credible
- Technical but accessible
- Business-focused
- Clear and direct
- No generic AI influencer language
- No fake claims or invented achievements

---

## 4. MVP Scope

### Included in MVP

- Manual input capture
- Supabase database
- Scheduled reminders
- AI-generated LinkedIn drafts
- Telegram reminder delivery
- Fallback topic generation
- Draft history
- Basic quality score
- Manual posting workflow

### Not included in MVP

- Automatic LinkedIn publishing
- Full analytics dashboard
- Multi-user support
- Payment system
- Advanced frontend
- Complex approval workflow
- LinkedIn scraping

---

## 5. Recommended Tech Stack

| Layer | Tool | Purpose |
|---|---|---|
| Backend platform | Supabase Free Plan | Database, Edge Functions, secrets, scheduling |
| Database | Supabase Postgres | Store inputs, GitHub activity, drafts, schedules, logs |
| Serverless logic | Supabase Edge Functions | Generate drafts, process inputs, send reminders |
| Scheduler | pg_cron + pg_net | Trigger reminders on posting schedule |
| Secrets | Supabase Vault / Edge Function secrets | Store Telegram, GitHub, and LLM keys |
| Manual input | Telegram Bot first | Fast input from phone |
| Reminder channel | Telegram Bot | Send draft reminders |
| GitHub source | GitHub REST API | Detect new repo/commit activity |
| AI generation | LLM API or local model endpoint | Generate LinkedIn drafts |
| Future frontend | Next.js + Supabase Auth | Optional dashboard later |

---

## 6. High-Level Architecture

```text
Telegram manual input
        ↓
Supabase Edge Function: create-input
        ↓
Supabase Postgres
        ↓
pg_cron scheduled trigger
        ↓
Supabase Edge Function: generate-post
        ↓
Decision logic:
    1. Use unused manual input if available
    2. Else use meaningful GitHub activity
    3. Else use fallback strategic topic
        ↓
LLM generates LinkedIn draft
        ↓
Save draft in Supabase
        ↓
Supabase Edge Function: send-reminder
        ↓
Telegram message to user
```

---

## 7. Content Decision Logic

The assistant should prioritize content sources in this order:

```text
1. Recent unused manual input
2. Recent meaningful GitHub activity
3. Saved unused idea
4. Strategic fallback topic
```

### Rule

If there is a manual input created within the last 7 days and `used_for_post = false`, use it.

If not, check recent GitHub activity from the last 7 days.

If no meaningful GitHub activity exists, generate a topic from the content pillars.

---

## 8. Posting Schedule

Recommended schedule:

| Day | Time | Content Type |
|---|---:|---|
| Monday | 09:00 | Business productivity / AI automation insight |
| Wednesday | 09:00 | Technical breakdown / workflow architecture |
| Friday | 09:00 | Build-in-public / project lesson |

Timezone:

```text
Africa/Tunis
```

---

## 9. Database Schema

### 9.1 `content_inputs`

Stores manual inputs from Telegram or future forms.

```sql
create table content_inputs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  source text not null default 'manual',
  raw_input text not null,
  category text,
  tools_used text,
  target_audience text,
  public_ok boolean not null default true,
  used_for_post boolean not null default false,
  used_at timestamptz
);
```

---

### 9.2 `github_activity`

Stores normalized GitHub activity.

```sql
create table github_activity (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  repo_name text not null,
  commit_sha text unique,
  commit_message text,
  commit_url text,
  author_date timestamptz,
  is_meaningful boolean default null,
  meaning_reason text,
  used_for_post boolean not null default false,
  used_at timestamptz
);
```

---

### 9.3 `content_drafts`

Stores generated LinkedIn drafts.

```sql
create table content_drafts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  source_type text not null,
  source_input_id uuid references content_inputs(id),
  github_activity_id uuid references github_activity(id),
  pillar text,
  angle text,
  detected_activity text,
  draft text not null,
  short_version text,
  cta text,
  hashtags text[],
  quality_score int check (quality_score between 1 and 10),
  status text not null default 'draft',
  posted_url text,
  posted_at timestamptz
);
```

---

### 9.4 `fallback_topics`

Stores evergreen fallback topics.

```sql
create table fallback_topics (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  pillar text not null,
  topic text not null,
  angle text,
  used_count int not null default 0,
  last_used_at timestamptz,
  active boolean not null default true
);
```

Example seed topics:

```sql
insert into fallback_topics (pillar, topic, angle) values
('AI automation', 'Why most AI automation fails without clean workflows', 'Workflow clarity before automation'),
('Data engineering', 'How data pipelines turn scattered data into decisions', 'Data structure creates business value'),
('Business productivity', 'The difference between using AI tools and building AI workflows', 'Tools vs systems'),
('Dashboards', 'Why dashboards should track decisions, not just metrics', 'KPI tracking with business context'),
('Build in public', 'What building small automation systems teaches about product thinking', 'Small systems reveal big workflow problems');
```

---

### 9.5 `delivery_logs`

Stores reminder delivery history.

```sql
create table delivery_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  draft_id uuid references content_drafts(id),
  channel text not null default 'telegram',
  recipient text,
  status text not null,
  error_message text
);
```

---

## 10. Edge Functions

### 10.1 `create-input`

Purpose:

- Receive manual input from Telegram or a simple frontend.
- Parse the message.
- Save it in `content_inputs`.

Responsibilities:

1. Validate incoming request.
2. Extract raw text.
3. Optionally detect category/tools from text.
4. Insert into `content_inputs`.
5. Send confirmation to Telegram.

Example confirmation:

```text
Saved your LinkedIn idea.
I will use it in the next scheduled post if it fits your brand.
```

---

### 10.2 `sync-github`

Purpose:

- Fetch recent GitHub commits.
- Store new activities in `github_activity`.

Responsibilities:

1. Call GitHub API for configured repositories.
2. Fetch commits from the last 7 days.
3. Ignore already stored commit SHAs.
4. Insert new commits.
5. Optionally run a lightweight LLM classification to mark `is_meaningful`.

Meaningful GitHub activity includes:

- New feature
- Automation workflow change
- Data pipeline improvement
- AI integration
- Dashboard/reporting improvement
- Architecture improvement
- Bug fix with useful lesson

Ignore:

- Typo fixes
- Formatting only
- Dependency bumps
- Minor cleanup
- Vague commits with no context

---

### 10.3 `generate-post`

Purpose:

- Decide what to post.
- Generate LinkedIn draft.
- Save draft.

Decision flow:

```text
Check unused manual input from last 7 days
    ↓ if found
Generate post from manual input
    ↓ else
Check meaningful unused GitHub activity from last 7 days
    ↓ if found
Generate post from GitHub activity
    ↓ else
Pick fallback topic
Generate educational/business post
```

Output saved to `content_drafts`:

- detected activity
- pillar
- angle
- draft
- short version
- CTA
- hashtags
- quality score

---

### 10.4 `send-reminder`

Purpose:

- Send generated draft to Telegram.
- Log delivery status.

Message format:

```text
LinkedIn reminder

Source used:
[manual input / GitHub / fallback topic]

Topic:
[topic]

Suggested angle:
[angle]

Draft:
[post draft]

CTA:
[CTA]

Action:
Review, edit, and post manually.
```

---

### 10.5 `scheduled-runner`

Purpose:

- Called by `pg_cron`.
- Orchestrates the scheduled workflow.

Responsibilities:

1. Optionally call `sync-github`.
2. Call `generate-post`.
3. Call `send-reminder`.
4. Log success/failure.

---

## 11. LLM Prompts

### 11.1 Manual Input Prompt

```text
You are Nader Ben Salah's LinkedIn personal brand assistant.

Nader's positioning:
He helps businesses improve productivity using AI automation and data engineering.

Core topics:
- AI automation
- workflow automation
- n8n
- AI assistants
- data engineering
- ETL pipelines
- dashboards
- KPI tracking
- business intelligence
- founder/product lessons

Manual input:
{{raw_input}}

Category:
{{category}}

Tools:
{{tools_used}}

Public status:
{{public_ok}}

Task:
Create a LinkedIn post based on this real activity.

Rules:
1. Do not invent details.
2. If something is private, anonymize it.
3. Connect the activity to a broader business or technical lesson.
4. Avoid hype and generic AI influencer language.
5. Make the post practical, credible, and clear.
6. Keep the tone professional but human.
7. The post should build Nader's brand around AI automation and data engineering.

Output JSON:
{
  "detected_activity": "",
  "pillar": "",
  "angle": "",
  "draft": "",
  "short_version": "",
  "cta": "",
  "hashtags": [],
  "quality_score": 1
}
```

---

### 11.2 GitHub Prompt

```text
You are Nader Ben Salah's LinkedIn personal brand assistant.

Nader's positioning:
He helps businesses improve productivity using AI automation and data engineering.

Recent GitHub activity:
{{github_activity}}

Task:
Analyze the GitHub activity and decide whether it is worth turning into a LinkedIn post.

Rules:
1. Ignore trivial commits such as typo fixes, formatting, dependency bumps, or vague updates.
2. If there is a meaningful change, create a build-in-public or technical lesson post.
3. Do not expose sensitive code or private details.
4. Explain the change in business-friendly language.
5. Connect technical work to productivity, automation, data quality, or better decision-making.
6. If no meaningful change exists, return NO_MEANINGFUL_GITHUB_ACTIVITY.

Output JSON if meaningful:
{
  "detected_activity": "",
  "pillar": "",
  "angle": "",
  "draft": "",
  "short_version": "",
  "cta": "",
  "hashtags": [],
  "quality_score": 1
}
```

---

### 11.3 Fallback Topic Prompt

```text
You are Nader Ben Salah's LinkedIn personal brand assistant.

Nader's positioning:
He helps businesses improve productivity using AI automation and data engineering.

Fallback topic:
{{topic}}

Pillar:
{{pillar}}

Angle:
{{angle}}

Task:
Create a practical LinkedIn post that builds authority around this topic.

Rules:
1. Do not pretend this is based on a recent real event.
2. Make the post educational and practical.
3. Connect the topic to business productivity.
4. Avoid generic AI hype.
5. Keep it clear and credible.

Output JSON:
{
  "detected_activity": "No recent activity detected. Fallback topic used.",
  "pillar": "",
  "angle": "",
  "draft": "",
  "short_version": "",
  "cta": "",
  "hashtags": [],
  "quality_score": 1
}
```

---

## 12. Scheduling with Supabase

Use `pg_cron` to call the `scheduled-runner` Edge Function.

Recommended schedule:

```text
Monday    09:00 Africa/Tunis
Wednesday 09:00 Africa/Tunis
Friday    09:00 Africa/Tunis
```

Example cron expressions may need UTC conversion depending on Supabase configuration.

Tunisia is usually UTC+1, so 09:00 Tunisia time is often 08:00 UTC.

Example:

```sql
select cron.schedule(
  'linkedin-post-reminder-monday',
  '0 8 * * 1',
  $$
  select net.http_post(
    url := 'https://PROJECT_REF.supabase.co/functions/v1/scheduled-runner',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer YOUR_FUNCTION_SECRET'
    ),
    body := jsonb_build_object('source', 'cron', 'day', 'monday')
  );
  $$
);
```

Repeat for Wednesday and Friday.

---

## 13. Environment Variables / Secrets

Required secrets:

```text
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
TELEGRAM_BOT_TOKEN
TELEGRAM_CHAT_ID
GITHUB_TOKEN
GITHUB_USERNAME
LLM_API_KEY
LLM_API_URL
FUNCTION_SECRET
```

Security rules:

- Never expose `SUPABASE_SERVICE_ROLE_KEY` to frontend clients.
- Use service role only inside Edge Functions.
- Validate incoming Telegram requests where possible.
- Use a custom `FUNCTION_SECRET` for scheduled internal calls.
- Keep GitHub token read-only if possible.

---

## 14. Implementation Plan

## Phase 1 — Supabase Setup

Tasks:

1. Create a new Supabase project.
2. Enable required extensions:
   - `pg_cron`
   - `pg_net`
   - `pgcrypto` if needed for UUID generation
3. Create database tables.
4. Add seed fallback topics.
5. Configure environment variables/secrets.

Deliverable:

- Supabase database ready.
- Tables created.
- Fallback topics inserted.

---

## Phase 2 — Manual Input Flow

Tasks:

1. Create Telegram bot with BotFather.
2. Implement `create-input` Edge Function.
3. Connect Telegram webhook to `create-input`.
4. Save incoming messages to `content_inputs`.
5. Send confirmation message to Telegram.

Deliverable:

- User can send an idea to Telegram.
- Idea is stored in Supabase.

---

## Phase 3 — Draft Generation

Tasks:

1. Implement `generate-post` Edge Function.
2. Query latest unused manual input.
3. Call LLM API with manual input prompt.
4. Parse JSON result.
5. Save draft in `content_drafts`.
6. Mark input as used.

Deliverable:

- System can generate a LinkedIn draft from manual input.

---

## Phase 4 — Telegram Reminder

Tasks:

1. Implement `send-reminder` Edge Function.
2. Format draft reminder message.
3. Send message through Telegram Bot API.
4. Insert row into `delivery_logs`.

Deliverable:

- Drafts are sent to Telegram as reviewable reminders.

---

## Phase 5 — Scheduled Runner

Tasks:

1. Implement `scheduled-runner` Edge Function.
2. Call `generate-post`.
3. Call `send-reminder`.
4. Add error handling and logging.
5. Configure `pg_cron` for Monday, Wednesday, Friday.

Deliverable:

- Automated scheduled LinkedIn reminders.

---

## Phase 6 — GitHub Fallback

Tasks:

1. Implement `sync-github` Edge Function.
2. Fetch recent commits from selected repos.
3. Store new commits in `github_activity`.
4. Add GitHub decision logic to `generate-post`.
5. Generate post from GitHub activity if no manual input exists.

Deliverable:

- System can create build-in-public posts from GitHub activity.

---

## Phase 7 — Fallback Topic Engine

Tasks:

1. Query unused or least-used topic from `fallback_topics`.
2. Generate post using fallback topic prompt.
3. Update `used_count` and `last_used_at`.
4. Save draft and send reminder.

Deliverable:

- System always has something useful to suggest, even without new activity.

---

## Phase 8 — Optional Dashboard

Future improvement:

Build a simple web dashboard using:

- Next.js
- Supabase Auth
- Supabase client
- Tailwind CSS

Dashboard features:

- View ideas
- View drafts
- Edit drafts
- Mark as posted
- Add posted URL
- Track post performance manually
- Manage fallback topics

---

## 15. MVP User Flow

### Manual input

User sends Telegram message:

```text
Built an n8n workflow that checks Google Classroom assignments, removes already processed ones, and sends only one random unfinished assignment.
Tools: n8n, Google Classroom API, Google Sheets.
Angle: automation should reduce cognitive load.
Public: yes.
```

System response:

```text
Saved your LinkedIn idea.
I will use it in the next scheduled post if it fits your brand.
```

Scheduled reminder:

```text
LinkedIn reminder

Source used:
Manual input

Topic:
Automation should reduce cognitive load.

Suggested angle:
Good automation does not just send more notifications. It helps people focus on the right next action.

Draft:
[Generated LinkedIn post]

CTA:
What workflow in your daily work creates the most unnecessary noise?

Action:
Review, edit, and post manually.
```

---

## 16. Quality Control Rules

The assistant should reject or downgrade content when:

- The input is too vague.
- The input contains private information.
- The generated post sounds generic.
- The post makes claims not supported by the input.
- The quality score is below 6.

If quality score is low, the system should send:

```text
I found an idea, but the draft quality is low.
Suggested action: add more context or use a fallback topic instead.
```

---

## 17. Success Metrics

MVP success is not measured by full automation. It is measured by consistency and usefulness.

Track:

- Number of manual inputs saved
- Number of drafts generated
- Number of reminders sent
- Number of posts actually published
- Number of fallback topics used
- Average quality score
- LinkedIn impressions/comments/manual performance notes

---

## 18. Future Enhancements

Possible improvements:

1. LinkedIn performance tracking manual entry.
2. Automatic topic recommendation based on best-performing posts.
3. Carousel idea generator.
4. GitHub README-to-post generator.
5. Voice note transcription.
6. Event-based posts from Google Calendar.
7. Draft approval workflow.
8. Web dashboard.
9. Post repurposing engine:
   - LinkedIn post
   - carousel
   - short video script
   - portfolio case study
   - GitHub README section
10. Multi-channel publishing assistant.

---

## 19. Final Recommended MVP

Build the first version in this order:

```text
1. Supabase database
2. Telegram manual input
3. Manual input → draft generation
4. Telegram reminder
5. Scheduled runner
6. Fallback topics
7. GitHub activity fallback
8. Optional dashboard
```

This keeps the system simple, useful, and aligned with the main goal:

> Turn real work and learning into consistent LinkedIn content that builds authority around AI automation and data engineering.
