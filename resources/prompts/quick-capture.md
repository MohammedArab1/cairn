# Quick ask capture

Input: a question and the answer.

Return JSON only:

```json
{
  "topic": "short topic title",
  "capabilities": [
    { "label": "Can explain the specific idea" }
  ]
}
```

Rules:

- One to three capability statements implied by the answer.
- Each label is a “can do” statement, not a topic name.
- Do not claim the learner already knows them; this is only a map entry.
- No duplicate labels.
- If the exchange is not about a learnable topic, return `{ "topic": "", "capabilities": [] }`.
- Use the provided sources only to confirm terms. Never claim the learner knows something.
