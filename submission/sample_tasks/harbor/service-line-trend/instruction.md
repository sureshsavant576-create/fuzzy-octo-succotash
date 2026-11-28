# Visual chart reading task

Inspect `/workspace/chart.png` and answer the question using only visible evidence in the image.

From Mon to Sun, did tickets increase or decrease, and by how much?

Write exactly one JSON object to `/workspace/answer.json` that follows this JSON Schema:

```json
{
  "type": "object",
  "required": [
    "direction",
    "amount"
  ],
  "properties": {
    "direction": {
      "type": "string",
      "enum": [
        "increased",
        "decreased"
      ]
    },
    "amount": {
      "type": "integer"
    }
  },
  "additionalProperties": false
}
```

Use an integer for numeric fields. For direction, write `increased` or `decreased`. Do not include extra keys or explanation text.
