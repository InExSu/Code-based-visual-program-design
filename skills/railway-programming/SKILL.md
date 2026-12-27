---
name: railway-programming
description: Design and review executable finite-state software as railway stations, tracks, signals and traces; use when preparing or modifying .railway.json models or their execution and verification.
---

# Railway programming

This repository uses a single declarative source, not informal drawings. Read [the model contract](../../docs/contract.md) and [order example](../../examples/order.railway.json) before edits.

1. State the task outcome, external events, terminal stations and explicit invariants. Name domain states, not implementation steps unless these truly are states.
2. Define each station once; use explicit stable track IDs. Specify finite domains, initial data, guards and atomic transitions.
3. Separate pure finite routing from external effects. Effect labels are requests only. Do not call a real service when exploring a model.
4. Run `node src/cli.js check path/to/model.railway.json`. On a counterexample, fix the source model or clarify the requirement; do not remove a valid invariant merely to pass. Treat incomplete as unproved.
5. Run a relevant positive and negative event sequence and generate the diagram/replay using the same executor. Do not maintain a duplicate graph by hand.
6. Save exact revision, check result, replay/counterexamples and unresolved limitations. Test actual entrypoints; visual acceptance must be observed in a real browser before claiming it.

The finite v1 profile has one train. Hierarchy, parallel processes, locks and arbitrary values require an explicit contract extension; never assume the checker proves external code or effects. Reuse the DRAKON and Petri ecosystem where its semantics fit; add compatibility mappings only with equivalence evidence.
