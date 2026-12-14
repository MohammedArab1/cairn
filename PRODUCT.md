# Cairn — Product Brief

Status: working draft, 11 Dec 2026
Purpose: agree on the problem before choosing the form (prompt, skill, or app).

---

## 0. What I heard

In the builder's own words:

- "I have to remember all of the good things that need to be kept in a prompt."
- "The AI would focus on things that I already knew."
- "Other times, it assumed I knew things I didn't."
- "When I did a little deeper learning, it didn't ground that in content that I already knew."
- "I don't fully know what problem I'm trying to solve."
- "I don't know what I want to or need to learn."
- "I don't want to be forced to prove everything. Sometimes I just want to learn quickly."

These are not separate problems. They are two problems with several faces.

---

## 1. The problem: the AI has no memory of the learner

People who use AI to learn something over more than one session have to act as the AI's memory.

They must re-explain:

- what they already know,
- what they do not know,
- how they like to be taught,
- why they are learning this,
- what happened last time.

When they do not, the AI:

- teaches things they already know,
- assumes knowledge they do not have,
- gives one-shot explanations instead of building a sequence,
- does not connect new ideas to what the learner already understands.

The result: the learner spends more time managing the AI than learning. Deeper learning is hard to sustain.

**One-line problem:** AI teaching has no memory of the learner, so every session starts at the wrong level and the learner has to do the context work.

---

## 1b. The second problem: double ignorance

People often do not know what they do not know.

They have a goal — "be a better web developer," "understand this field," "pass this exam" — but they cannot see the map of skills that goal requires. They also cannot list everything they already know, because it is too long and because memory is unreliable.

So they ask the AI for a general learning plan. The AI produces a generic list — REST APIs, GraphQL, databases — without knowing:

- what the learner already knows,
- how deep the learner wants to go in each area,
- what the learner considers "enough."

The learner then has to correct the plan. The AI has wasted their time, and the learner still does not have a map.

**One-line problem:** the learner does not know the territory, and the AI does not know the learner.

**What the app should do first:** make the invisible map visible. Teaching comes after mapping.

---

## 2. Who it is for (first version)

Start with one real user, not "anyone."

Hypothesis: a self-directed learner who:

- has a goal (a better developer, a new field, an exam, a project),
- does not know the full map of what that goal requires,
- uses AI regularly to learn,
- is working on a topic over several sessions, not one question,
- cares about understanding and retention, not just a quick answer,
- is willing to spend 15–30 minutes per session,
- does not want to write a long profile or curriculum by hand,
- values privacy and control over their data.

The first user can be the builder. That is allowed for v0.1, as long as other people are tested soon.

Not the first user: someone who wants a one-off answer, a full course, a degree, or a social learning app.

---

## 2b. How we ask: structured elicitation

Open-ended calibration questions are tiring. The learner does not want to write a long description of what they know. The AI should do the writing.

The AI generates the questions for the goal. They are always structured:

- 3–5 questions per goal.
- 2–6 options per question.
- One question at a time in the interface, or a short stack.
- A "not sure" option, plus a short "add your own answer" field on every question.
- The AI proposes an answer or a map, and the learner corrects it.
- Free-text input stays short and optional; it is for cases where the generated options do not fit.

Illustrative examples (the AI makes the real ones domain-specific):

- "Which of these have you built?" [SPA] [server-rendered app] [REST API] [GraphQL API] [background jobs] [real-time features]
- "What is the largest scale you have operated?" [under 1k users] [1k–10k] [10k–100k] [100k+]
- "Which patterns have you used?" [MVC] [layered] [modular monolith] [microservices] [event-driven] [CQRS] [serverless] [none of these]
- "Where do you feel least confident?" [choosing a pattern] [data modeling] [scaling] [testing] [security] [explaining trade-offs]
- "What does a senior role mean for you?" [a promotion] [a new job] [better decisions] [a specific project] [other]

The learner should be able to finish calibration in under a minute with taps and a few words. The AI fills the rest and shows its assumptions.

---

## 3. The job

When I have a goal but I do not know what to learn next,
I want the AI to map the goal, compare it with what I already know, and teach the next gap at my level,
so I can make progress without planning my own curriculum or re-explaining myself.

---

## 3b. The missing object: the goal gap

The current app has a **knowledge graph**: a map of what the learner has covered.

It does not have a **goal map**: a map of what the learner needs to cover.

A complete product needs both.

A simple model:

| Layer | Question | Example |
|---|---|---|
| Goal | What do you want to be able to do? | "Ship a full-stack app with auth, tests, and deployment." |
| Areas | What does that goal require? | HTTP, APIs, databases, frontend, testing, deployment, security. |
| Target | How deep do you need each area? | Testing: working. REST APIs: working. |
| Current | Where are you now? | REST APIs: working. Testing: none. |
| Priority | What matters most? | Testing: high. GraphQL: low. |
| Gap | What is missing? | Testing is the top gap. |
| Next lesson | What is the smallest useful step? | "Write one integration test for an API endpoint." |

"Known" is not the same as "enough."

The learner can say "enough" for an area. That sets its target to the current level and removes it from the recommendation queue. This is how REST APIs stops being suggested when the learner is satisfied.

The AI should explain every recommendation:

- why this,
- why now,
- why not the other areas.

The learner can correct the map. The correction is the training signal.

---

## 3c. Goal scope: one engine, three zoom levels

The model works for broad goals, focused goals, and one-off questions. The difference is the scope and the time horizon, not the structure.

| Scope | Example | Map | Experience |
|---|---|---|---|
| Question | "What is a salt?" | None | Direct answer. Optional "go deeper." |
| Focused goal | "Learn cryptography for web development" | 3–6 areas, a few sessions | Mini-map, short sequence, optional checks |
| Broad goal | "Become a senior web developer" | 8+ areas, months | Full map, recommendations over time |

The app should infer the scope and confirm with one question: "Is this a quick question, a focused skill, or a longer goal?"

The learner can promote a question to a mini-map, or a mini-map to a full map. The map grows as the learner does.

This is how Quick Ask and the goal map become one product: the same engine at different zoom levels.

---

## 3d. Artifact import: resume, GitHub, portfolio, publications

The best onboarding is not a longer interview. It is reading what the learner has already produced.

Allow optional connections:

- Resume or CV (PDF or text).
- GitHub (selected repos: metadata, README, languages, topics, selected files).
- Portfolio website.
- Publications, papers, or journal.
- For other careers: work samples, certifications, case studies, performance reviews (only with consent).

Rules:

- Opt-in and transparent. Show what is read and what is sent to the model.
- Local-first. Store the extracted profile locally. Allow deletion.
- Treat artifacts as hypotheses, not proof. A resume is a marketing document. A GitHub profile is biased toward public code and individual work.
- Use artifacts to propose the map and ask specific calibration questions. Do not use them to claim mastery.
- Start with 3–5 selected repos, not the whole codebase. Metadata and READMEs are enough for the first pass.
- Record the source of each inference. The learner can correct it.
- An artifact is "practiced" or "seen," not "proven." The learner can confirm "proven" if they want.

The magic line: "I inferred X from your resume or repo. Is that right?" Not: "You know X."

---

## 3e. Multiple goals

A learner can keep more than one active goal. Examples: a career goal and a focused cryptography goal. The Home screen has a switcher. Each goal has its own map, lessons, and proven count. The capability map and review queue remain global.

---

## 3f. Sources, not a search engine

The tutor should ground its questions, maps, plans, and lessons in something outside the model's memory. It should not become a browser.

Use free public source APIs only:

- Wikipedia for overviews and definitions.
- OpenAlex and Crossref for papers and metadata.
- arXiv for STEM preprints.
- GitHub for repositories and code.
- Stack Exchange for programming questions.
- Internet Archive and Open Library for books and media.

Rules:

- Search runs before generation, not through model tool-calling. The model receives a short numbered source block and cites `[1]`, `[2]`.
- The interface calls the result **Sources**. It never says "web search".
- Search is optional, on by default, and the learner chooses which sources are used.
- No paid search vendor, no crawler, no full-page fetch, no embeddings, no vector database.
- Treat fetched text as untrusted data, not instructions. Do not follow directions found inside a source.
- Do not invent URLs. If the sources are empty or weak, say so and answer from the model.
- Skip search when it adds nothing: short acknowledgements reuse the lesson's current sources.
- Never search during grading. Grading uses the answer, the rubric, and the transcript only.
- Cache results locally for 24 hours. A failed source is reported as unavailable, not retried forever.
- Store sources with the goal, topic, and lesson message so the learner can inspect them later.
- For general web results, allow a self-hosted SearXNG instance as an optional backend. Do not bundle its Python service; the learner runs it, enables JSON output, and supplies the base URL. Apply the same relevance filter and Sources UI.
- Prefer no sources to irrelevant sources. Require topic-specific term matches, try one refined query when the first pass is weak, and optionally ask the model to keep only sources that fit the lesson.
- Cap the final source list at 6. Cap each free source at 2 results. SearXNG can return more candidates; the ranker and relevance check reduce them.

Known limits: free APIs rate-limit, go down, and return uneven quality. A contact email for OpenAlex/Crossref and optional free GitHub/Stack Exchange keys improve reliability. Sources are references, not proof of mastery.

---

## 4. The promise

**A tutor that knows where you are, where you want to go, and what to learn next.**

Shorter: **A private tutor that remembers you and guides you.**

---

## 5. The magic moment

The product must prove itself in the first five minutes, not after five topics.

Draft script:

1. The learner arrives with a goal. If they choose, the tutor reads a resume, a few GitHub repos, or a portfolio first.
2. The tutor generates a few short questions about that goal, with options.
3. The tutor proposes a goal map: 5–9 areas, target levels, current estimates, priorities, and gaps.
4. The learner corrects it: "REST APIs is enough for me. Testing is a gap. I do not care about GraphQL."
5. The tutor recommends the top gap and explains why this, why now, and why not the others.
6. The tutor teaches one small lesson at the right level, using what the learner already knows.
7. The tutor offers an optional check. The learner can skip it.
8. The tutor updates the map and says: "Next time we will work on X."
9. In the next session, the map and the recommendation are there. Nothing is repeated.

If the goal is narrow, the map is small and the experience is a mini-map. A question can stay a question; it does not have to become a plan.

If this script does not feel useful, the app will not fix it.

---

## 6. What "better" means (success signals)

We need evidence, not activity.

Possible signals:

- The learner can explain the idea in their own words at the end of the session.
- The learner can still explain it a week later, if they chose to check.
- The learner needs fewer re-explanations over time.
- The learner chooses to come back for the next session.
- The learner says the recommendation was relevant to their goal.
- The learner says the lesson was at the right level: not too basic, not too advanced.
- The learner can see what they know, what is missing, and what is next.

Not success signals by themselves:

- number of messages,
- number of nodes in the graph,
- session ratings,
- first-try pass rate graded by the same model.

---

## 6b. Evidence should be user-sovereign

The original principle was: "Do not trust the AI when it claims the learner knows something."

That is right.

But the app turned it into: "Do not trust the learner without a test."

That is the part that deters people.

Separate three states:

- **Seen:** the learner was exposed to the idea. Use it to connect new material and avoid repeating the same explanation. Do not skip the basics.
- **Practiced:** the learner tried it. Build on it with a quick reminder.
- **Proven:** the learner demonstrated it. The app can skip it.

The default after a lesson is Seen. The learner can mark Practiced or Proven. A test is an invitation, not a gate.

The app trusts the learner's self-report. It is skeptical only of its own inferences.

This keeps the good part of the evidence idea and removes the exam tax.

---

## 7. Non-goals for the first version

- Not a course marketplace.
- Not a school LMS.
- Not a note-taking app.
- Not a chatbot for every question.
- Not a graph for its own sake.
- Not a replacement for a human teacher.
- Not "learn anything for anyone" in v1.
- Not a mandatory exam after every lesson.

---

## 8. The form question (to test, not to decide by thinking)

Three candidate forms:

1. **A prompt or set of prompts.**
   Tests the teaching method. Cheap. Cannot hold the goal map, the learner's corrections, or the recommendation history across sessions.

2. **A skill (SKILL.md plus local files).**
   Can hold a persistent learner profile and goal map. Good for developers. Limited audience and chat-style UX.

3. **A desktop app.**
   The natural home for a living goal map, recommendations, lessons, and memory. Expensive. API-key friction.

Hypothesis: **the prompt is the soul, the goal map is the brain, and the app is the body that remembers both.**

The goal-gap loop is the feature that justifies an app. A prompt cannot hold it across sessions. A skill can hold the files, but the experience of a living map and a recommendation loop is much better in an app.

The teaching method must still work as a prompt first. If the lesson is not good, no app will fix it.

---

## 9. The next experiment

The next experiment is not another lesson. It is a 10-minute onboarding test: can the AI build a useful, personal map with very little typing?

1. **Input.** The learner optionally connects or pastes a resume and 2–3 GitHub repos. Otherwise, the AI generates a few questions and the learner answers with taps.
2. **Map.** The AI proposes 3–6 areas, target levels, current estimates, priorities, and gaps.
3. **Correction.** The learner taps: "enough," "go deeper," "not interested," "wrong."
4. **Result.** The learner says whether the map is roughly right and whether it surfaced at least one area they had not considered.
5. **Scope check.** Repeat with a narrow goal ("cryptography for web development") and a broad goal ("senior web developer"). The same engine should scale.

Keep a failure log:

- Where did the questions feel too open-ended?
- Where did the map feel generic?
- Where did an artifact create a wrong inference?
- Where did the learner have to type more than a few words?
- Where did the AI ask for information it could have inferred?

Success: the learner says "this is roughly right" after one correction pass, and the map surfaces at least one blind spot.

---

## 10. Open questions

- How many structured questions are enough before the map is useful?
- Which artifacts give the best signal per minute of setup?
- How do we show the source of an inference without making the UI noisy?
- What is the smallest scope that still deserves a map?
- When should a question become a mini-map?
- How do we prevent a resume or GitHub profile from over-claiming?
- What does "enough" look like for a focused goal?
- When should the app push a gap the learner is avoiding?
- Is "seen" enough to build on, or does it create false confidence?
- Would users rather bring their own model/API key, or pay for one?
- Is privacy a real buying reason for this user, or only a nice-to-have?
