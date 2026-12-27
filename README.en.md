> [!IMPORTANT]
> **Development moved to [DRAKON Railway, Petri & Model Checker](https://github.com/InExSu/VSCode-DRAKON-Railway-Petri-Model-Checker).** The shared executor, interactive `.railway.json` viewer, trace and checking now live there. [Contract and agent skill](https://github.com/InExSu/VSCode-DRAKON-Railway-Petri-Model-Checker/tree/main/railway-programming). This repository preserves the historical v0.1 prototype.

# Railway Programming

[Русский](README.md) · [Model contract](docs/contract.md) · [Agent skill](skills/railway-programming/SKILL.md)

A finite-state program described by stations, directed tracks, events, signal guards and atomic finite-data updates. One source powers execution, an offline diagram, trace replay and bounded reachability checking. This is an executable reference profile for software, not a real railway controller; a small agent skill documents the workflow.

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

Version 0.1 supports a single train with cycles and terminal stations. Hierarchical calls, resource blocks, concurrent trains, liveness proofs, integration with the existing DRAKON VS Code extension and real-browser acceptance are not implemented or confirmed. See the [Russian README](README.md) for the complete mapping, and [contract](docs/contract.md) for semantics.

The old DAG prototype is preserved on [legacy/dharma-dag-2026-12-27](https://github.com/InExSu/Code-based-visual-program-design/tree/legacy/dharma-dag-2026-12-27), commit c0052a6c. Git history is retained.
