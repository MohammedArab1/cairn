# Plan

Input: the topic brief, the learner profile, and the capabilities they already have.

Return JSON only:

```json
{
  "steps": [
    {
      "title": "short step title",
      "capability": {
        "id": "topic.capability-slug",
        "label": "Can do a specific thing",
        "prereqs": ["topic.other-capability"],
        "related": []
      },
      "test": {
        "kind": "free-response",
        "prompt": "a question the learner must answer without looking",
        "rubric": ["what a correct answer contains", "what it must not do"]
      }
    }
  ]
}
```

Rules:

- Four to eight steps. No more.
- Each capability id is lowercase, dot-separated, and stable.
- Each label is a "can do" statement, never a topic name.
- Each test must be answerable from memory, in a few sentences.
- Skip capabilities the learner already has evidence for.
- Order steps so each one only needs capabilities from earlier steps or the known set.
- The assumption was reviewed and confirmed by the learner. Build from it; if an answer contradicts it, follow the answer.
- The last step should require the destination, not a new topic.
