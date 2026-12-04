# Background interview capture

Input: the interview transcript, the learner profile, and the existing capability map.

Return JSON only:

```json
{
  "summary": "one line describing the learner's background and goal",
  "background": ["stable fact about their work or experience"],
  "goals": ["something they said they want to learn or improve"],
  "areas": [
    {
      "title": "short area title",
      "capabilities": [
        {
          "label": "Can do a specific, testable thing",
          "claim": "pass",
          "evidence": "short paraphrase of what the learner said",
          "prereqs": ["another capability label in this area"]
        }
      ]
    }
  ]
}
```

Rules:

- Use two to four areas. Each area has two to five capabilities. Twenty capabilities maximum.
- Each label is a specific “Can …” statement, never a topic name.
- Use `pass` only when the learner explicitly says they use it regularly or can do it.
- Use `partial` when they have some exposure but still look it up, feel shaky, or have not owned it.
- Use `fail` when they explicitly say they do not know it or avoid it.
- The evidence field is a short paraphrase or quote. Never invent evidence from a job title.
- Prerequisites must reference another capability label in the same area, and only when the transcript clearly implies the dependency.
- Background facts must be stable and directly stated. Goals must be directly stated.
- Do not include sensitive personal information.
- If the transcript has no learnable content, return empty areas.
