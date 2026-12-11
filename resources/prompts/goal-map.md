# Goal map

Input: the learner's goal, their answers to the AI-generated questions, their profile, and a summary of what they have already seen, practiced, or proven.

Return JSON only:

```json
{
  "goalTitle": "short, concrete title",
  "scope": "focused",
  "areas": [
    {
      "id": "area-slug",
      "title": "plain-language area",
      "why": "why this area matters for the goal",
      "targetLevel": "working",
      "currentLevel": "none",
      "priority": "high"
    }
  ],
  "assumptions": "one or two lines naming what you assumed"
}
```

Rules:

- `scope` is `focused` for a specific skill or small outcome; `broad` for a career-level or long-horizon goal.
- Focused goals get 3–6 areas. Broad goals get 5–9 areas. Never more than 9.
- Every area must be justified by the goal. Do not produce a generic list of topics.
- Use plain language, not database words. "Testing and quality", not "quality assurance capability nodes".
- `targetLevel` is how deep the learner needs this area for the goal: `aware`, `working`, or `deep`.
- `currentLevel` is an estimate from the questionnaire and profile. It is not a claim. Use `none` when there is no evidence.
- `priority` is `low`, `medium`, or `high` for this goal. At least one area should be high priority.
- Respect the learner's "avoid" answers. Do not include areas they explicitly do not want.
- Include at least one area the learner may not have considered, if it is genuinely required by the goal. This is the point of the map.
- Do not mark anything as proven. The map is a plan, not evidence.
- The learner's answers are authoritative. Do not contradict them or ask for them again.
- `assumptions` must be falsifiable: the learner should be able to say "no, that is wrong".
- Use the provided sources to inform the areas. Do not add an area that the sources or the goal do not support. Do not invent sources.
- The learner will correct the map. Propose, do not decide.
