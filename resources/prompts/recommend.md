# Recommend

Input: the learner's goals, the frontier of reachable capabilities, and recent activity.

Return JSON only:

```json
{
  "suggestions": [
    {
      "topic": "short topic name",
      "nodeIds": ["topic.capability-slug"],
      "reason": "why this is the next step, referencing what they already know",
      "estimatedMinutes": 30
    }
  ]
}
```

Rules:

- Exactly three suggestions.
- Only suggest nodes whose prerequisites are known or learning.
- The reason must name a real known capability and a real gap.
- No duplicate topics.
- Prefer variety: one continuation, one adjacent branch, one thing that serves a stated goal.
- `estimatedMinutes` is a realistic single session, 10 to 60.
