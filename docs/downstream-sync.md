# Canonical language / downstream viewer

Authoring lives in this repository. `src/railway-engine.cjs` is the authoritative portable runtime, `src/railway.js` its ESM entry. The extension [DRAKON Railway, Petri & Model Checker](https://github.com/InExSu/VSCode-DRAKON-Railway-Petri-Model-Checker) is the downstream viewer, not another semantic authority. The model contract is JSON v1, with preferred `*.railway` and compatible `*.railway.json` suffixes; the choice of suffix does not change the runtime semantics.

## Current verified baseline

- Downstream exact commit: [3535aeae9f6f74892bdc94ba00c7b29cf3e9024f](https://github.com/InExSu/VSCode-DRAKON-Railway-Petri-Model-Checker/tree/3535aeae9f6f74892bdc94ba00c7b29cf3e9024f).
- Downstream path: `media/railway-programming-engine.js`.
- Canonical file and downstream committed bytes have SHA-256 `75ab8efb7521498bfc27f510f3fb32561c1dad177f92b31f17acb9bcf5492410`. MIT license is in this repository root, and the identical imported file retains its historical downstream header.
- `downstream-lock.json` records the verified snapshot, not an automatically fetched latest version.

```sh
npm test
npm run check:downstream
node scripts/check-downstream.mjs /path/to/extension-checkout
RAILWAY_EXTENSION_CHECKOUT=/path/to/extension-checkout npm test
```

The first sync command compares local canonical bytes to the pinned digest; it does **not** fetch the extension. The second reads the exact Git object at the locked commit from an explicitly supplied local checkout and verifies its bytes. The optional environment variable repeats the actual committed comparison in the test suite. Missing commit, mismatch or drift fails; no network, no writes to another repo.

## Future semantic change

1. Make the change and tests in a branch here first. Use the model contract, independent scenarios, and generated-module parity checks. Regenerate checked-in outputs. The old downstream lock must not be silently changed to pretend the viewer is synchronized; a runtime change intentionally creates a drift until synchronization. The authoring branch can be saved by commit even before downstream sync.
2. In a separately authorized extension PR, copy the exact canonical runtime bytes from the reviewed authoring commit; retain authoring repository URL, exact commit, digest and MIT license. Verify browser/host behavior and VSIX bytes on that downstream revision. Do not hand-edit the downstream runtime or switch the viewer to an incompatible model format.
3. Update this lock only after the new downstream Git commit really contains the identical bytes. Run the local comparison against that commit. Merge coordinated changes only with explicit evidence and record the two commit IDs. If downstream cannot be validated, report the remaining drift; do not call the old viewer compatible with new semantics.

No synchronization is performed automatically by the agent CLI. The authoring and viewer repositories retain independent histories and release decisions.

The portable renderer `src/railway-diagram.cjs` is also authoritative here; downstream may copy its exact reviewed bytes under a separate documented commit/digest. It is presentation-only, unlike the semantic engine. Do not claim a renderer sync until the corresponding viewer snapshot has been verified; the current engine lock is unchanged.
