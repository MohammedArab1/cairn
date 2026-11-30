# Writeback

Input: the session summary, the step, and the test result.

Return JSON only:

```json
{
  "evidence": [
    { "nodeId": "topic.capability-slug", "kind": "lesson", "result": "pass", "note": "short factual note" }
  ],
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

- Add evidence only for things the learner actually demonstrated in this session.
- Never add evidence for a capability that was only mentioned or explained.
- `profileUpdates` are suggestions; keep them rare and specific.
- `suggestedNodes` must connect to existing nodes with prereqs or related edges.
- `planAdjustments` may only `skip`, `reorder`, or `add`. Never delete evidence.
- Use empty arrays when there is nothing to say.
