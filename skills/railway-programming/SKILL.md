---
name: railway-programming
description: Design, generate and verify executable finite-state software as railway stations, tracks, signals and traces. Use for authoring .railway models and their generated JavaScript.
---

# Railway programming

Source of truth is one declarative `*.railway` model (preferred short suffix). Compatible `*.railway.json` is identical JSON v1; do not keep both as independent sources. Use legacy suffix when working with VS Code extension 0.10.0; the short suffix is intended for the next compatible viewer build. Read [contract](../../docs/contract.md), [positive example](../../examples/order.railway) and [expected scenarios](../../examples/order.scenarios.json). Do not maintain a second manually synchronized graph or edit generated code.

## Workflow

1. **Requirements before routes.** State business goal, allowed external events, initial configuration, terminal outcomes, explicitly forbidden combinations, and assumptions about inputs. Write requirements or a short acceptance list before the model. If a resource/parallel process/hierarchy is essential, identify it as unsupported in v1; do not pretend one train models all processes.
2. **Stations and data.** Use one stable ID per actual control state. Declare finite domains for all data, complete initial values, and terminal stations without outgoing tracks. Separate computation/data from routing; a long function is not automatically a station.
3. **Tracks and signals.** Assign each transition its own stable ID, source/target, event and optional conjunction of typed equality guards. For the same station and event guards must be mutually exclusive in reachable configurations. A missing match is blocked; overlapping matches are ambiguity, not a priority list. Use atomic finite `set` and symbolic `effect` labels only. Never perform external I/O in a model or guard. Explicitly encode requirements in `forbidden`; do not weaken a valid assertion to make a test green.
4. **Independent acceptance scenarios.** Author a happy path, blocked attempt, alternative terminal and any relevant repeated/ambiguous event. Write expected status, exact track IDs, source/target, data and effect names from requirements, not by accepting the program's observed output. Use [scenario format](../../docs/contract.md#acceptance-and-generation). Red signal must preserve state and emit no effects.
5. **Check and correct the model first.** `node src/cli.js check model.railway`; then `node src/cli.js verify model.railway model.scenarios.json`. A counterexample lists exact events and tracks. Reproduce with `run` or open the model in DRAKON Preview — Railway Programming in a compatible VS Code build. Fix the source and rerun. A matching deliberate-negative scenario is not a passing model; incomplete is not proof. Cycles alone are not failures.
6. **Generate and verify JS.** `node src/cli.js generate model.railway model.generated.cjs`; `node src/cli.js check-generated model.railway model.generated.cjs`. The module embeds the validated source and canonical runtime byte-for-byte; use `require(...).initial()/dispatch()/replay()/check()`. Do not edit generated modules. Regenerate after any model or runtime change. For SVG/HTML replay use `diagram` / `render` from the same source.
7. **Evidence and handoff.** Save source + independent scenarios + generated artifact (where the project needs it), exact commit, CLI statuses, actual trace/counterexample, and unsupported requirements. Run repository tests. Distinguish the finite model proof from external adapters, scheduling, durability, real-data acceptance and actual VS Code installation.

## Limits and downstream compatibility

v1 is one train; no concurrent trains, lock arbitration, hierarchy, arbitrary guards/code, real effect execution or general liveness proof. Do not introduce speculative fields. Extend the language only with a formal contract, representative scenarios, implementation and evidence for the same semantics.

The canonical executor is `src/railway-engine.cjs`; `src/railway.js` is a thin ESM entry. If the runtime changes, follow [downstream sync](../../docs/downstream-sync.md). Downstream copies must be exact pinned bytes, not separately edited implementations.
