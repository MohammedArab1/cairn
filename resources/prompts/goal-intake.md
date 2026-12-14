# Goal intake

Input: the learner's goal, their profile, and a summary of what they have already seen, practiced, or proven.

Return JSON only:

```json
{
  "goalTitle": "short, concrete title",
  "scope": "focused",
  "questions": [
    {
      "id": "q1",
      "text": "Which of these have you built?",
      "kind": "multi",
      "options": ["SPA", "REST API", "Background jobs", "Something else"]
    }
  ],
  "assumptions": "one or two lines naming what you assumed"
}
```

Rules:

- Ask 3–5 questions. No open-ended questions. Every question must have 2–6 short options.
- Use a unique id for every question and do not repeat an option inside the same question.
- `kind` is `single` when only one answer makes sense, `multi` when several can be true.
- Cover only what you need to build the map: current level, what they have built or done, what "better" means, where they feel least confident, how much time they have, and what they want to avoid.
- Use the goal's own domain. A web developer goal gets software options; a cryptography goal gets cryptography options; a history goal gets history options.
- Be specific. "Which of these have you done?" is better than "Tell me about your experience."
- Include a broad escape option such as "Something else" or "Not sure" when the list might not fit.
- Do not ask for information the learner already gave in the goal or profile.
- Do not ask for sensitive personal information.
- `assumptions` must be falsifiable: the learner should be able to say "no, that is wrong".
- The learner will answer with taps, and may add one short custom answer per question. Keep the whole questionnaire under a minute.
- Use the provided sources to make the questions current and specific. Do not quote or summarize them at length.
