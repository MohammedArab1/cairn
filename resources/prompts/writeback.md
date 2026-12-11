# Writeback

Input: the session summary, the step, the goal area, and the check result.

Return JSON only:

```json
{
  "profileUpdates": [
    { "field": "preferences.explanationStyle", "value": "examples-first", "reason": "short reason" }
  ],
  "suggestedNodes": [
    { "id": "topic.next-capability", "label": "Can do a specific thing", "prereqs": ["topic.capability-slug"], "related": [] }
  ],
  "planAdjustments": [
    { "stepId": "s2", "action": "skip", "reason": "already demonstrated" }
  ]
}
```

Rules:

- Do not propose evidence. The check step already records it.
- `profileUpdates` are suggestions; keep them rare and specific.
- `suggestedNodes` must connect to existing nodes with prereqs or related edges.
- `planAdjustments` may only `skip`, `reorder`, or `add`. Never delete evidence.
- Use the provided sources only for suggested next topics. Do not add evidence from them.
- Use empty arrays when there is nothing to say.
