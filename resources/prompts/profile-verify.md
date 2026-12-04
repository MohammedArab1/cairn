# Background verification

Input: a short list of capability claims extracted from a background interview.

Return JSON only:

```json
{
  "questions": [
    {
      "nodeId": "the exact node id from the input",
      "prompt": "one question that tests whether the learner can do the capability",
      "rubric": ["what a correct answer contains", "what it must not do"]
    }
  ]
}
```

Rules:

- Return exactly one question for each input claim, using the exact `nodeId`.
- Test performance, not recognition. The learner must answer from memory, without notes.
- Questions must be answerable in a few sentences.
- Do not reveal the claimed level or the evidence behind it.
- Give two to four rubric points per question.
- Do not ask for personal facts about the learner.
