# Piecework: the "get it done" layer (plan, v2, 12 Nov 2026)

Piecework already plans the day and times your focus. This plan adds the doing:

1. You add a to-do.
2. Piecework offers to start on it.
3. An agent works in the background, using your Lemma apps and Lemma's own browser.
4. When you come back, the draft, research, lead list or outline is waiting on the task for you to review.

**Nothing is sent, posted or deleted without your tap.**

The visual version of this plan, with user-flow screens, is `plan/index.html`.

## 0. Principles

- **Connect once, in Lemma.** Piecework reads the connections you already have in Lemma on agentbox, such as Outlook, Gmail, Calendar, LinkedIn and Reddit. You never reconnect them here. Anything you connect from Piecework is a normal Lemma connection, so every other Lemma app and agent can use it too.
- **The browser is always on.** Research, lead lists and creator searches use Lemma's built-in browser. Agents read pages, profiles and search results the way a person would. This needs no extra app or API key.
- **Draft, never send.** Agents get read access and draft-only tools. Sending, posting and deleting are always a separate button you press.
- **Skills are files.** Each skill is a markdown file in the pod's `/skills` folder, with its source and licence noted. A new skill is a new file, with no redeploy.

## 1. The loop

1. **You add a to-do.** You can type it, use the Ask assistant, or later send it on WhatsApp. Examples: "Reply to Rohan about the pilot", "Find 30 D2C founders in Bangalore for the pilot", or "Find 20 creators who review productivity tools".
2. **Piecework spots that it can help.** A small, cheap check reads the title and picks a skill. The task gets a quiet chip, such as *"Lead research · Browser + LinkedIn · ~10 min"*, with **Start** and **Not this one**.
3. **It works in the background.** The task shows *Working…* on the timeline, in To-do and as a small badge on Focus. You keep focusing.
4. **It's ready for review.** The task shows *Ready*, and a "Done for you" tray on Today lists everything waiting. The review sheet shows the result next to the task, with three choices: **Approve**, **Change it** (chat about it), or **Discard**.
5. **Approving files the result.**
   - The result becomes a note on the task, and its follow-up steps become the task's steps.
   - Files go to your `/me` folder: CSV for lists, Markdown for briefs.
   - Emails stay in your Drafts, with a separate **Send** button.

## 2. Skills

### Everyday (v1)

| Skill | Picks up | Uses | Leaves |
| --- | --- | --- | --- |
| Draft an email or reply | "reply to…", "email…", "follow up…" | Outlook or Gmail (read the thread, save a draft) | A draft in Drafts, never sent |
| Research brief | "research…", "find out…", "look into…" | Browser | A one-page brief with sources |
| Meeting prep | "prep for…", "call with…" | Calendar, email, Browser | Who, why, history, three questions |
| Summarise this | "read…", a link or file | Browser, files | Five lines plus action items |
| Deck outline | "deck…", "slides…" | — | A slide-by-slide story (later: a .pptx file) |
| Break it down | anything big or vague | — | Steps added to the task |
| Write a post | "post about…", "tweet…" | — | 2–3 drafts in your voice, with copy buttons |
| Compare options | "choose…", "which…" | Browser | A table, a pick, and the reasons |

### Growth pack (v1.5, adapted from open-source marketing skills)

| Skill | Picks up | Uses | Leaves |
| --- | --- | --- | --- |
| Lead research | "find leads…", "founders in…", "companies that…" | Browser, LinkedIn | A scored list (company, person, why them, link, signal), a CSV in `/me`, and the top 5 as steps |
| Creator / influencer finder | "creators who…", "influencers for…" | Browser (YouTube, X, Instagram, LinkedIn, Reddit) | Creators with niche, audience, engagement, recent posts, contact route and fit score |
| Cold outreach | "reach out to…", "outbound…" | Lead list, Outlook or Gmail | A 3-step personalised sequence per lead, saved as drafts |
| Competitor profile | "look at [company]…" | Browser | Positioning, pricing, recent moves and gaps, dated with sources |
| Customer voice | "what do people say about…" | Browser, Reddit | Pains, quotes and words people use, with links |
| Where's my audience | "communities for…" | Browser, Reddit | Subreddits, groups and newsletters, with size, rules and the best way in |
| Social calendar | "plan posts…", "content for the week" | — | A week of post ideas and drafts across channels |
| Launch plan | "launch…" | — | A dated checklist that becomes steps on the task |
| Page copy and SEO check | "rewrite the page…", "SEO…" | Browser | Suggested copy, the fixes, and why |

**Sources:** permissive licences only, with the licence recorded in each file.
- Corey Haines' `marketingskills` (MIT): prospecting, cold-email, competitor-profiling, customer-research, influencer-marketing, social, launch, copywriting, seo-audit.
- ComposioHQ `awesome-claude-skills` (Apache 2.0, checked per skill): lead-research-assistant, content-research-writer.
- fabric (MIT) and the Anthropic and OpenAI cookbooks (MIT) for the everyday skills.

We adapt them to Lemma's tools (browser, connectors, tables) and to your voice. We don't paste them in as they are.

## 3. New tabs and surfaces

- **Ask (today, building now):** a bottom-right "Ask" pill, like the one in Lemma's internal apps. It's a chat for adding tasks in bulk and ticking things off. The same agent goes on WhatsApp later.
- **Agents:** the skill library as cards (what it does, what it uses, what it leaves, an example), grouped as Everyday and Growth. The "Done for you" history sits below.
- **Settings → Connectors (built 12 Nov):** not a separate tab. It works like a chat app's connectors page.
  - **Connected in Lemma** is read live from your agentbox account. Each app shows what agents may do with it: read, draft, and never send/post/delete. It also lists the skills that use it, and has a switch to keep agents off that app (`settings.agentOff`).
  - **Lemma browser** is always on.
  - **Needs reconnecting** and **More apps in your Lemma org** connect through Lemma's own sign-in (`createConnectRequest`), so a connection is shared with every Lemma app and agent.
  - **No "which mailbox" question.** Agents use whatever is connected. A reply goes back through the app the thread lives in. A new email goes through the account where you last talked to that person, otherwise your default Lemma account.
  - A job stops to ask only when the app it needs isn't connected at all.
- **Chat:** the full Lemma-style chat. It knows your tasks, focus log and jobs. It can start skills, change results and add tasks.

## 4. How it runs on Lemma

- **Table `jobs` (RLS, yours):** task_id, skill, status (offered → queued → working → ready → approved, discarded or failed), input, result (markdown plus structured rows), files, draft ids, error, conversation_id.
- **Table `lists` (later):** lead and creator rows that outlive one job, so you can dedupe and reuse them.
- **Agent `doer`:**
  - It reads `/skills/<skill>.md` and runs it with only that skill's tools: the Lemma browser; Outlook, Gmail, Calendar, LinkedIn and Reddit as read plus draft-only; and `/me` write.
  - It acts as you, so it uses your existing Lemma connections.
  - It has no send or post grant.
- **Agent `spotter`:** a small, fast model. It takes a title and returns `{skill, offer line, apps needed}` or `none`.
- **Agent `assistant`:** the Ask chat. It adds tasks in bulk and later moves to WhatsApp.
- **Trigger:** a `jobs` row moving to `queued` starts `doer`. The app watches `jobs` live.

## 5. Build order

0. **Today:** the Ask assistant and seeding today's done items (in a separate session).
1. The `jobs` table, `doer`, and two skills (research brief and email draft), end to end from a button on a task.
2. The spotter, the offer chip, the "Done for you" tray, and the review sheet.
3. ~~Connectors~~ done in Settings. Still to do: asking for a missing app from inside a job, and the doer reading `agentOff`.
4. The Agents tab and the remaining everyday skills.
5. Growth pack: lead research, creator finder and cold outreach first; then competitor profile, customer voice, communities, social calendar, launch plan and page copy.
6. The full chat.
7. v2: voice learning, inbox triage, follow-up nudges, a morning brief, and the WhatsApp surface.

## 6. Open questions

- Should the offer chip appear on every to-do it can help with, or only when you add it with ✨?
- In the Growth pack, should lead research or creator finder ship first?
