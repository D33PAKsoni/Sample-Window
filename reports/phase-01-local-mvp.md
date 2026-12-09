# Phase 1 Completion Report — Local MVP

- **Phase**: 1 · Local coding (Contracts, synthetic reference fixture, pure TypeScript simulator, offline comparison UI, and core checks)
- **Status**: **Completed (1 non-blocking check Pending: automated Chrome screenshot capture)**
- **Date**: 2026-12-09
- **Commit**: `Pending` (`e:\AWS_Project` is not yet initialized as a Git repository; Git initialization and commit tracking are part of Phase 2 setup)
- **Engine Version**: `0.1.0-phase1`
- **Pinned Scenario Packet**: `helene-phase1-synthetic` (`rev-01`), SHA-256 `417C46F695BE2BC61AD03FDDEA72C732FBCC14D4530D73C202A3E3C7FBFF12EB`

---

## 1. Exit Gate Summary

| Order | Phase 1 Task | Status | Evidence Summary |
|---:|---|---|---|
| 1 | `ScenarioPacketV1` contract and synthetic reference scenario (2 uncertain crossings, detour, 5 batches, 4 intake times) | **Passed** | `validatePacket` validates `fixtures/phase1-reference.scenario.json` and `public/scenarios/helene-phase1-synthetic/rev-01/scenario.json` with zero orphan references; rejects unsupported versions, naive timestamps, out-of-hours slots, and orphan IDs. |
| 2 | Pure TypeScript directed-graph evaluator and capacitated intake-slot allocator | **Passed** | Crossing A (`crossing-A`, `W–E` 10 min vs. `W–D–E` 80 min detour) evaluates to **5 assigned when available** vs. **1 assigned (`B5`) when unavailable** at `10:00 EDT`. |
| 3 | `rankCrossings` and per-batch change attribution | **Passed** | At `10:00 EDT`, `crossing-A` ranks **#1 (`+4`, gained `B1, B2, B3, B4`, unchanged `B5`)** and `crossing-B` ranks **#2 (`0`, `1 vs. 1`)**. At `10:20 EDT`, all branches return **0 assignments (`0 vs. 0`)** with `allZeroImpact = true`. |
| 4 | Offline local React screen (exercise clock, ranked crossings, schematic map, dated evidence cards, side-by-side open/closed results, batch outcome table) | **Passed** | Bundled Vite app builds to static assets (`90.3 kB` total gzipped) with zero AWS SDKs, external fonts, mapping APIs, or live network calls. Verified via SSR markup test (`tests/phase1-ui-render.test.tsx`). |
| 5a | Run build and core tests on local runtime | **Passed** | `npm run typecheck`, `npm test` (11/11 tests passing), and `npm run build` all exit with code `0`. |
| 5b | Automated browser screenshot capture | **Pending** | Local preview server ran on `http://127.0.0.1:4173/`, but automated Chrome DevTools attachment failed because Chrome remote debugging was unavailable (`ENOENT: ...\Chrome\User Data\DevToolsActivePort`). |

---

## 2. Shipped Artifacts and Modules

| Path | Purpose |
|---|---|
| `src/domain/contracts.ts` | `ScenarioPacketV1` TypeScript interfaces, strict zoned/UTC ISO-8601 parsers, and `validatePacket(input, filePath)` referential integrity validator. |
| `src/domain/evidence.ts` | Time-gated evidence resolution (`resolveCrossingEvidence`, `resolveAllCrossings`); enforces that missing, future, draft/rejected, expired, conflicting, scheduled-only, and imagery-only (including missing capture time) observations yield `unknown`. |
| `src/domain/route.ts` | Active edge filtering and deterministic Dijkstra shortest-path routing (`buildDirectedAdjacency`, `computeShortestPaths`) over directed arcs. |
| `src/domain/allocate.ts` | Earliest-dispatch and 30-hour deadline eligibility, slot seat expansion, deterministic Kuhn maximum-cardinality bipartite matching, and exhaustive 6-code unassigned classification (`not_yet_collected`, `no_compatible_lab`, `no_route`, `missed_deadline`, `no_eligible_slot`, `slot_capacity`). |
| `src/domain/compare.ts` | `evaluateScenario`, `compareCrossing`, and `rankCrossings` (reusing the conservative baseline for uncertain candidates and breaking ties deterministically on `crossingId`). |
| `src/domain/index.ts` | Barrel export for pure domain functions and contracts. |
| `fixtures/phase1-reference.scenario.json` | Phase 1 reference synthetic scenario packet (`helene-phase1-synthetic`, `rev-01`). |
| `fixtures/index.ts` | Validated static loader for bundling the synthetic fixture offline. |
| `public/scenarios/helene-phase1-synthetic/rev-01/scenario.json` | Byte-identical static Hosting packet at `/scenarios/{id}/{revision}/scenario.json`. |
| `src/ui/App.tsx` | Local tabletop replay screen implementing F1–F7 (scenario header, exercise clock slider + presets, ranked calls, side-by-side worlds, dated evidence source cards, batch outcome table, and copyable run reference). |
| `src/ui/SchematicMap.tsx` | Offline interactive SVG corridor schematic showing hubs (`H1–H3`), junctions (`Q, W, D, E`), labs (`L1, L2`), travel times, 80-minute detour, and clickable uncertain crossings (`A, B`). |
| `src/ui/formatters.ts` | `America/New_York` display time formatting and non-color-only status/reason labels. |
| `src/ui/styles.css` | Offline responsive stylesheet using system UI and monospace font stacks. |
| `src/main.tsx`, `index.html` | Browser entry point with zero external network dependencies. |
| `tests/phase1-engine.test.ts` | 10 unit and integration tests covering contract validation, 5-vs-1, 1-vs-1, ranking, 10:20 clock cutoff, evidence integrity, all 6 unassigned reasons, one-way closures, exact cutoff boundary, augmenting-path capacity matching, reverse crossing direction, and monotonicity. |
| `tests/phase1-ui-render.test.tsx` | Component render test verifying default 10:00 UI output and absence of external asset URLs. |
| `package.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore` | Project build, strict TypeScript configuration, and Vitest test runner setup. |

---

## 3. Exact Commands and Observed Outputs

### 3.1 Runtime check

**Command**
```powershell
foreach ($cmd in @('node','npm','pnpm','yarn','bun','git')) { $c = Get-Command $cmd -ErrorAction SilentlyContinue; if ($c) { Write-Output "$cmd : $($c.Source) | $(& $cmd --version)" } else { Write-Output "$cmd : MISSING" } }
```

**Observed output**
```text
node : C:\Program Files\nodejs\node.exe | v24.19.0
npm : C:\Program Files\nodejs\npm.ps1 | 11.17.0
pnpm : C:\Users\Soni\AppData\Roaming\npm\pnpm.ps1 | 12.4.2
yarn : MISSING
bun : MISSING
git : C:\Program Files\Git\cmd\git.exe | git version 2.55.0.windows.4
```

### 3.2 Dependency installation

**Command**
```powershell
npm install --no-audit --no-fund
```

**Observed output**
```text
added 105 packages in 47s
npm warn allow-scripts 3 packages have install scripts not yet covered by allowScripts:
npm warn allow-scripts   esbuild@0.25.12 (postinstall: node install.js)
npm warn allow-scripts   esbuild@0.21.5 (postinstall: node install.js)
npm warn allow-scripts   esbuild@0.21.5 (postinstall: node install.js)
npm warn allow-scripts
npm warn allow-scripts Run `npm approve-scripts --allow-scripts-pending` to review, or `npm approve-scripts <pkg>` to allow.
```

### 3.3 TypeScript typecheck, Vitest suite, and Vite production build

**Command**
```powershell
npm run typecheck; Write-Output "TYPECHECK_EXIT=$LASTEXITCODE"; npm test; Write-Output "TEST_EXIT=$LASTEXITCODE"; npm run build; Write-Output "BUILD_EXIT=$LASTEXITCODE"
```

**Observed output**
```text
> sample-window@0.1.0 typecheck
> tsc --noEmit

TYPECHECK_EXIT=0

> sample-window@0.1.0 test
> vitest run


 RUN  v2.1.9 E:/AWS_Project

 ✓ tests/phase1-engine.test.ts (10 tests) 32ms
 ✓ tests/phase1-ui-render.test.tsx (1 test) 82ms

 Test Files  2 passed (2)
      Tests  11 passed (11)
   Start at  02:22:45
   Duration  1.23s (transform 349ms, setup 0ms, collect 674ms, tests 114ms, environment 0ms, prepare 409ms)

TEST_EXIT=0

> sample-window@0.1.0 build
> tsc --noEmit && vite build

vite v6.4.6 building for production...
transforming...
✓ 39 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   0.45 kB │ gzip:  0.31 kB
dist/assets/index-CZkMJT4G.css   11.60 kB │ gzip:  3.00 kB
dist/assets/index-1F-jW-va.js   288.81 kB │ gzip: 86.99 kB
✓ built in 1.36s
BUILD_EXIT=0
```

### 3.4 Static scenario packet checksum

**Command**
```powershell
Get-FileHash -Algorithm SHA256 public/scenarios/helene-phase1-synthetic/rev-01/scenario.json | Format-List
```

**Observed output**
```text
Algorithm : SHA256
Hash      : 417C46F695BE2BC61AD03FDDEA72C732FBCC14D4530D73C202A3E3C7FBFF12EB
Path      : E:\AWS_Project\public\scenarios\helene-phase1-synthetic\rev-01\scenario.json
```

### 3.5 Local preview server and automated browser screenshot check (Pending)

**Command**
```powershell
npx vite preview --host 127.0.0.1 --port 4173 --strictPort
```

**Observed browser DevTools attachment output**
```text
Could not connect to Chrome. Check if Chrome is running and remote debugging is enabled by going to chrome://inspect/#remote-debugging.
Cause: ENOENT: no such file or directory, open 'C:\Users\Soni\AppData\Local\Google\Chrome\User Data\DevToolsActivePort'
```

---

## 4. Pending Checks, Known Limitations, and Deviations

1. **Pending check — Live browser screenshot capture**:
   - **Reason**: Google Chrome remote debugging was not active in the host environment (`DevToolsActivePort` absent).
   - **Mitigation & consequence**: Added `tests/phase1-ui-render.test.tsx` to verify the rendered DOM markup of `<App />` deterministically, and verified the production static build (`dist/`). To capture the visual screenshot locally at any time (or during Phase 2 localhost vs. Amplify preview comparison), run `npm run preview -- --host 127.0.0.1 --port 4173` and open `http://127.0.0.1:4173/` in a browser (with `chrome://inspect/#remote-debugging` enabled if automating via DevTools).
2. **Pending repository commit**:
   - **Reason**: `e:\AWS_Project` did not contain an initialized `.git` repository at the start of Phase 1 (`fatal: not a git repository (or any of the parent directories): .git`).
   - **Consequence**: None for local runtime execution; initialize Git (`git init`) and commit the Phase 1 baseline at the start of Phase 2 before adding `amplify.jsonc` and database migrations.
3. **Known Phase 1 architectural boundaries (per specification)**:
   - **Direct pure-engine execution**: As permitted by §3 ("During the local MVP the pure engine can run directly"), `App.tsx` invokes `rankCrossings` synchronously (`<1 ms` for the Phase 1 graph). Moving evaluation into `src/worker/simulation.worker.ts` with request-ID stale-response filtering is scheduled before the larger historical GIS replay in Phase 3/4.
   - **Single-crossing what-if scope**: Holds all other uncertain crossings unavailable in both branches; multi-crossing combinations remain a post-MVP stretch goal.
   - **Schematic geometry & synthetic inputs**: Uses schematic node coordinates and synthetic exercise records rather than clipped 2024 TIGER/Line WGS84 road geometry or cropped NOAA emergency imagery (scheduled for Phase 3).
   - **Zero cloud coupling**: No AWS CLI, Amplify Gen 3 config, PostgreSQL/PostGIS migrations, or Data API calls are included in Phase 1.

---

## 5. Handoff for Phase 2 (`reports/phase-02-aws-setup.md`)

1. Initialize Git in `e:\AWS_Project` and commit the Phase 1 baseline; verify `.gitignore` keeps secrets, `.env*`, `node_modules/`, and `dist/` untracked.
2. Enable Chrome remote debugging (or open `http://127.0.0.1:4173/` manually) to capture the side-by-side localhost vs. Amplify preview screenshot required in Phase 2 step 5.
3. Install/verify AWS CLI v2, Python GIS dependencies (`geopandas`, `shapely`, `rasterio`), configure an authorized AWS profile, and add the `aws-amplify` skill via `aws configure agent-toolkit` and `aws agent-toolkit add-skill --skill-name aws-amplify`.
4. Provision the Amplify Gen 3 **Basic** app in `us-east-1`, enable PostgreSQL + PostGIS migrations with public read-only RLS, deploy the bundled Phase 1 replay to preview, and record all verification evidence in `reports/phase-02-aws-setup.md`.
