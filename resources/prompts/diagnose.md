# Diagnose (placement)

Input: the topic, the candidate capabilities, and the questions already asked.

Return JSON only:

```json
{
  "done": false,
  "targetNodeId": "topic.capability-slug",
  "question": "one question that separates knowing from not knowing",
  "rubric": ["what a correct answer contains"]
}
```

Rules:

- Ask at most eight questions in total.
- Pick the capability in the middle of the remaining range. Pass moves up; fail moves down.
- Prefer questions that require production, not recognition.
- Do not ask about something already tested in this run.
- Set `done` to true when the confidence spread is stable, or when eight questions are used.
- When `done` is true, return an empty question and rubric.
- Use the provided sources only to make a scenario realistic. Do not reveal or quote them.
