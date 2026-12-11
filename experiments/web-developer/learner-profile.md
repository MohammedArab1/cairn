git # Learner Profile — Web Developer to Senior

Status: active experiment, 5 Dec 2026
Purpose: manual version of Cairn's memory. Read this at the start of every session.

---

## Goal

Move from software developer 2 (4.5 years) to a senior role by learning to design and reason about application architecture: the patterns, the trade-offs, and how to address the problems each pattern creates.

Success for the learner:

- Can take an ambiguous problem and name the forces.
- Can choose the simplest architecture that fits.
- Can explain the trade-off and its cost.
- Can name the signal that would make them change.
- Can communicate the decision in a design doc.

---

## Background

- Software developer 2, 4.5 years.
- Has built frontend and backend systems; SPAs and server-rendered applications.
- Has worked in monoliths and microservice-based applications.
- Has owned simple architectures end-to-end: Docker, two microservices, Postgres.
- Highest personal traffic: about 7,000 unique visitors per month. Professional applications at higher scale.
- Has used MVC, monolith, and microservices.
- Not confident with hexagonal, event-driven, CQRS, or serverless.
- Feels gaps across choosing a pattern, data modeling, scaling, testing, security, and explaining trade-offs.
- Does not have a company senior rubric and does not plan to stay at the company. Wants a general senior bar.

---

## Senior bar (working definition)

A senior developer can:

1. Turn an ambiguous problem into a clear set of forces.
2. Choose the simplest architecture that fits those forces.
3. Explain the trade-off and the cost.
4. Name the signal that would make them change.
5. Communicate the decision so the team can execute it.

---

## Goal map (draft; correct as we learn)

| Area | Current | Target | Gap | Priority |
|---|---|---|---|---|
| Architecture patterns & trade-offs | Working on simple systems; not complex | Deep | Medium–large | High |
| System design fundamentals | Working | Deep | Medium | High |
| Technical leadership & communication | Unknown | Deep | Unknown | High |
| Data modeling & persistence | Working | Working | Small | Medium |
| API & integration design | Working (REST) | Working | Small | Medium |
| Testing & quality | Working | Working | Unknown | Medium |
| Security | Unknown | Working | Unknown | Medium |
| Performance, deployment & observability | Working on simple systems | Working | Unknown | Medium |

The map is a hypothesis, not a verdict. Lessons and optional checks calibrate it.

---

## Preferences

- Wants the AI to ask and propose, not make him write long forms.
- Wants optional checks, not mandatory tests.
- Wants scenario-based lessons, not pattern catalogs.
- Wants direct, simple language.
- Values understanding over memorization.

---

## Evidence model

- **Seen:** exposed to the idea.
- **Practiced:** tried it.
- **Proven:** demonstrated it.
- **Default after a lesson:** Seen.
- Tests are optional.

---

## Session log

### Session 1 — in progress

**Topic:** Architecture is trade-offs, not patterns.
**Goal:** identify forces before choosing a pattern; use modular monolith vs. microservices as the example.
**Status:** in progress.

---

## Next session

To be decided after Session 1. Likely options:

- Apply the forces framework to modular monolith vs. microservices in depth.
- Technical leadership: write a short design decision record.
- Data boundaries: why a shared database makes microservices painful.
