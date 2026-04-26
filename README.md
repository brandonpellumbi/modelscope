# ModelScope

ModelScope is a lightweight AI evaluation dashboard for comparing prompt behavior across mock model providers. It is built to show AI product thinking without requiring API keys on day one.

![ModelScope dashboard preview](assets/preview.png)

## What It Demonstrates

- Prompt-suite design and scoring rubrics
- Deterministic model simulation for repeatable demos
- Evaluation metrics: pass rate, quality score, cost, latency, token estimate
- Data visualization and JSON export
- Testable JavaScript scoring logic

## Run Locally

```bash
cd modelscope
./run.sh
```

That runs the tests, starts the local server, and prints the URL.

Manual commands:

```bash
npm test
npm run serve
```

No install step is required. The server prints the exact local URL and keeps running until you press `Ctrl+C`. It starts on `http://127.0.0.1:4173`, or the next open port if that one is busy.

You can also open `index.html` directly in a browser.

## Next Upgrade Ideas

- Add OpenAI, Anthropic, or local-model adapters
- Persist runs in SQLite
- Add pairwise preference judging
- Support CI checks for prompt regressions
- Import datasets from CSV or JSONL
