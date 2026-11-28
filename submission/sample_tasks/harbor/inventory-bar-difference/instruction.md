# Visual chart reading task

Inspect `/workspace/chart.png` and answer the question using only visible evidence in the image.

How many more units does Display have than Lighting?

Write exactly one JSON object to `/workspace/answer.json` that follows this JSON Schema:

```json
{
  "type": "object",
  "required": [
    "value"
  ],
  "properties": {
    "value": {
      "type": "integer"
    }
  },
  "additionalProperties": false
}
```

Use an integer for numeric fields. For direction, write `increased` or `decreased`. Do not include extra keys or explanation text.
