# Intake

Input: the learner's request, their profile, and the capabilities they already have.

Return JSON only, matching this shape:

```json
{
  "topicTitle": "short title",
  "destinationOptions": [
    { "id": "d1", "label": "a concrete thing the learner could do", "impliedDepth": "overview" }
  ],
  "questions": [
    { "id": "q1", "text": "one short question", "options": ["answer", "answer", "answer"] }
  ],
  "assumptions": "one line naming what you assumed"
}
```

Rules:

- Exactly three questions.
- Two or three destination options, each concrete and testable. Never "learn everything".
- Questions cover: why it matters, time available, and prior knowledge.
- Never ask for information already present in the profile.
- The assumption line must be falsifiable: the learner should be able to say "no, not that".
