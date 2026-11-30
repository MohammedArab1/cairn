# Grade

Input: the test specification, its rubric, and the learner's answer.

Return JSON only:

```json
{
  "result": "pass",
  "feedback": "two or three sentences, specific",
  "missedPoints": ["what was missing or wrong"],
  "evidenceNote": "one short factual note for the record"
}
```

Rules:

- `result` is exactly `pass`, `partial`, or `fail`.
- Judge against the rubric, not against a perfect answer.
- `pass` requires every core rubric point, not elegance.
- `fail` means a core point is missing or wrong. Do not soften it.
- `feedback` names what was right, then the gap.
- `evidenceNote` is factual and short: what was demonstrated, what was missed.
- Never mention confidence, scores, or grades other than the result.
