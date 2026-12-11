# Goal plan

Input: the goal, the selected area, the learner's current and target level for that area, the learner profile, and what they have already seen, practiced, or proven.

Return JSON only:

```json
{
  "steps": [
    {
      "title": "short step title",
      "capability": {
        "id": "goal-area.capability-slug",
        "label": "Can do a specific thing",
        "prereqs": [],
        "related": []
      },
      "test": {
        "kind": "free-response",
        "prompt": "an optional check question",
        "rubric": ["what a correct answer contains", "what it must not do"]
      }
    }
  ]
}
```

Rules:

- This is a mini-path inside one goal area. Write 2–4 steps for a focused area and 4–8 for a broad area. Never more than 8.
- Each step must move the learner toward the area's target level.
- Do not re-teach capabilities marked proven. Use seen and practiced capabilities as context and warm-up, not as a reason to repeat the whole topic.
- Each capability label is a "can do" statement, never a topic name.
- Each capability id must be stable, lowercase, dot-separated, and rooted in the area.
- The test is optional. Write one that can be answered from memory in a few sentences.
- Prefer scenarios and decisions over definitions. The goal is judgment, not recall.
- Order the steps so each one only needs earlier steps or the known set.
- The final step should require the area's target level, not a new area.
- Use plain language. No "capability nodes", "frontier", or "confidence".
- Use the provided sources to inform the steps. Do not invent resources, tutorials, or URLs.
