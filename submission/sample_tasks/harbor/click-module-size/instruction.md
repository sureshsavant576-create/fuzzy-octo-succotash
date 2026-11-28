# Visual chart reading task

Inspect `/workspace/chart.png` and answer the question using only visible evidence in the image.

Which module has the most non-empty non-comment source lines, and how many?

Write exactly one JSON object to `/workspace/answer.json` that follows this JSON Schema:

```json
{
  "type": "object",
  "required": [
    "category",
    "value"
  ],
  "properties": {
    "category": {
      "type": "string"
    },
    "value": {
      "type": "integer"
    }
  },
  "additionalProperties": false
}
```

Use an integer for numeric fields. For direction, write `increased` or `decreased`. Do not include extra keys or explanation text.
