# Railway Programming

[Русский](README.md) · [Model contract](docs/contract.md) · [Agent skill](skills/railway-programming/SKILL.md)

A finite-state program described by stations, directed tracks, events, signal guards and atomic finite-data updates. One source powers execution, an offline diagram, trace replay and bounded reachability checking. This repository is the **authoring toolkit for AI agents**: the Railway language specification, skill, CLI, validation, generation and tests. It is not a real railway controller. [DRAKON Railway, Petri & Model Checker](https://github.com/InExSu/VSCode-DRAKON-Railway-Petri-Model-Checker) is the separate interactive viewer, simulator, checker and counterexample player.

Both tools use the same **`*.railway.json` v1** profile. Models, scenarios and semantics are developed here first; the extension consumes a verified pinned executor snapshot, not an independently evolving implementation. CLI and SVG generation remain useful without VS Code.

![Order railway](examples/order.svg)

Node.js 18+, no dependencies:

```sh
npm test
node src/cli.js check examples/order.railway.json
node src/cli.js run examples/order.railway.json reserve paid finish
node src/cli.js diagram examples/order.railway.json examples/order.svg
npm run demo
```

Open the generated `demo.html` to replay the actual executor trace. Each station has one stable ID. A track is an explicit event-triggered transition. If no track or multiple tracks are enabled, the train stays at its current station and emits no effect. External effects are symbolic requests; no external services are called. Finite reachability checks report forbidden states, ambiguous transitions, dead ends and counterexample traces. Budget exhaustion is incomplete, not proof.

Version 0.1 supports a single train with cycles and terminal stations. Hierarchical calls, resource blocks, concurrent trains, liveness proofs and executable code generation for other languages remain future work. The extension source already integrates the profile: open a `*.railway.json` file with **Reopen Editor With… → DRAKON Preview — Railway Programming** in a build containing that feature. This does not establish Marketplace publication. Its pinned downstream baseline is [3535aeae](https://github.com/InExSu/VSCode-DRAKON-Railway-Petri-Model-Checker/tree/3535aeae9f6f74892bdc94ba00c7b29cf3e9024f), `media/railway-programming-engine.js`. It includes a strict text parser and improvements not yet in the earlier authoring executor. The next authoring step is to reconcile these changes and document compatibility/drift checks; thereafter sync semantic updates from this repository by exact commit and digest, not separate implementations. See the [Russian README](README.md) for the complete mapping, and [contract](docs/contract.md) for semantics.

The old DAG prototype is preserved on [legacy/dharma-dag-2026-12-27](https://github.com/InExSu/Code-based-visual-program-design/tree/legacy/dharma-dag-2026-12-27), commit c0052a6c. Git history is retained.
