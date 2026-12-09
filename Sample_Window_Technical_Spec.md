# Sample Window
## Technical specification and phased implementation plan

**Project status** Planned implementation · **Target** AWS Amplify Your Ideas, Social Good · **Scope** Solo MVP, approximately 33–43 hours  
**Decision** Build the local simulation first. Do the AWS, tool, and data setup tomorrow in Phase 2.  
**Intended use** Historical replay and tabletop exercises for county environmental-health teams.

## Phase 1 — Code the local MVP today

**Target effort** 4–6 hours. Start with deterministic fixtures and the core decision. This phase requires no AWS credentials, cloud account, Docker, external imagery, or mapping API. Use your existing local tools. If a required runtime is missing, write the fixture, module contracts, and pure functions first. Record the pending run and verify it once that runtime is installed in Phase 2.

| Order | Build task | Done when |
|---:|---|---|
| 1 | Create the `ScenarioPacketV1` contract and one synthetic scenario with two uncertain crossings, a detour, five sample batches, and four intake times. | A fixture validates and every ID reference resolves. |
| 2 | Build a pure TypeScript directed-graph evaluator and an intake-slot allocator. | Road open and closed states give the expected 5-versus-1 outcome in the fixture below. |
| 3 | Add `rankCrossings` and compute which individual batches change under each assumption. | Crossing A ranks first with +4. Crossing B has zero change. |
| 4 | Wire a local screen with the exercise clock, ranked crossings, batch outcome table, and side-by-side open/closed results. A simple schematic map is sufficient. | A user can complete the workflow with the bundled fixture and network disconnected. |
| 5 | Run the build and core tests where the runtime is available. Capture a screenshot or short local recording. | `reports/phase-01-local-mvp.md` records shipped modules, actual test evidence, known limitations, and any deferred setup. |

**Start in ANtigravity with this handoff**

> Implement Phase 1 only, using the Sample Window technical specification. Start with the bundled synthetic fixture and pure TypeScript engine. Build the minimum local UI after the 5-versus-1 and 1-versus-1 checks pass. Keep the browser path independent of AWS and live data. At the end, fill in `reports/phase-01-local-mvp.md` with the exact commands and observed outputs. If a prerequisite is unavailable, record the affected check as pending.

## 1. Problem, objective, and boundaries

### Problem statement

After flooding, a county environmental-health coordinator must get well-water samples from collection hubs to a lab that can still start testing within the required window. The relevant information lives in different places. A road announcement may be stale or describe a scheduled reopening. Aerial imagery may show damage with no authoritative declaration of passability. A reachable lab may have no eligible intake slot. When several crossings are uncertain, the coordinator needs to know **which status confirmation could change the most sample outcomes**.

The historical setting is Hurricane Helene in western North Carolina. EPA reported that its Asheville mobile lab had tested more than 500 drinking-water samples by October 22, 2024. A separate North Carolina state laboratory memo documented a 30-hour window for starting bacteriological well-water testing and a change in its operating schedule. NCDOT documented a scheduled December 17 reopening for a U.S. 70 bridge in Swannanoa. The app uses the location and dated evidence as historical context. Its batches, lab locations or roles, travel times, intake slots, and what-if responses are exercise inputs. [EPA deployment update](https://www.epa.gov/newsreleases/second-epa-mobile-water-laboratory-deployed-north-carolina-assist-communities-impacted) · [State lab memo](https://slph.dph.ncdhhs.gov/doc/Memo_to_Submitters_Well_water_Testing_schedule_Helene_12112024.pdf) · [NCDOT announcement](https://www.ncdot.gov/news/press-releases/Pages/2024/2024-12-17-us-70-bridge-swannanoa-reopen.aspx)

### Objective

Rank uncertain crossings by the change in the number of already collected sample batches that could start testing on time if the crossing were available versus unavailable. Explain that ranking with a source, its timestamp and status, the affected batches, and a comparison of the modeled outcomes.

| Measure | MVP acceptance target |
|---|---|
| Decision correctness | Exact results on the reference fixture and a separate holdout fixture. Every assigned batch reaches an eligible slot, with capacity enforced across the whole run. |
| Decision speed | Benchmark target of 50% lower median time to identify the best call versus a manual source packet. Record actual times and accuracy for each task. |
| Evidence integrity | Zero cases in the test suite where missing, ambiguous, stale, aerial-only, or merely scheduled evidence becomes a confirmed-open road. |
| Public usability | No account required. A bundled replay runs even when the evidence API is unavailable. A complete demo fits under three minutes. |

### Users and constraints

- **Primary user** County environmental-health lab logistics coordinator, exercising the pickup and lab handoff.
- **Secondary user** Public reviewer or hackathon judge, opening and repeating a published scenario.
- **Maintainer** Solo builder who reviews evidence joins, publishes immutable packets, and keeps release records.
- **MVP scope** One historical incident, one Buncombe County corridor, approximately three hubs, two modeled labs, three candidate crossings, and up to twelve synthetic batches in the finished historical replay.
- **Boundaries** Exercise mode only. Use public sources and synthetic batches. No resident locations, patient information, release of real test results, automatic dispatch, live road safety determinations, or water safety advice. Public users have read access to published evidence and local-only what-if controls.

## 2. Features and use cases

| ID | Feature | User-visible behavior |
|---|---|---|
| F1 | Open a scenario | Launch a named, versioned exercise with its data timestamp and the initial replay time. |
| F2 | Rank calls | Show uncertain crossings sorted by the difference in on-time batch counts, with the two counts visible. |
| F3 | Compare outcomes | Select a crossing and compare its available/unavailable results. Show gained, lost, and unchanged batch IDs. |
| F4 | Inspect evidence | Open source cards with the originating link, observed and published times, validity, and the edge that was matched. |
| F5 | Move the exercise clock | Recompute eligibility. Show why a sample reachable by road can still miss testing. |
| F6 | See the outcome by batch | Show assigned lab and slot when feasible, timing slack, or a specific reason when unassigned. |
| F7 | Reproduce a run | Keep scenario revision and clock visible and use them in any exported or shared run reference. |
| F8 | Publish a reviewed revision | Maintainer validates and versions roads, evidence, and scenario inputs. Deployment places the chosen revision in the public app. |

### Use-case diagram

```mermaid
flowchart LR
    C["County coordinator"]
    J["Judge or public reviewer"]
    M["Scenario maintainer"]
    subgraph App["Sample Window"]
        U1(["Open historical replay"])
        U2(["Rank first confirmation"])
        U3(["Compare crossing outcomes"])
        U4(["Inspect dated evidence"])
        U5(["Advance exercise clock"])
        U6(["Review and publish revision"])
        U2 --> U3
        U3 --> U4
        U5 --> U2
    end
    C --> U1
    C --> U2
    C --> U5
    J --> U1
    J --> U3
    M --> U6
```

**Primary use case.** The coordinator opens the incident at a fixed exercise time, sees two uncertain crossings, selects the higher-ranked one, examines why its status is uncertain, and compares both outcomes. The coordinator moves the clock forward and sees whether the benefit remains. The exercise ends with a recommended **verification priority** and an explanation of which batch outcomes it could affect.

**Exception behavior.** A crossing with no valid evidence stays unknown. A disconnected batch shows “No modeled path.” A reachable but late batch shows “Missed test-start deadline.” If the evidence API is unreachable, the local simulation is unaffected. If no single crossing changes the result, show a zero-impact result with a note that the MVP holds all other uncertain crossings unavailable.

## 3. Technical architecture

### Logical architecture

```mermaid
flowchart TD
    subgraph Prep["Maintainer tools"]
        P["Local Python GIS preparation"]
        V["Validate and publish version"]
        P --> V
    end
    subgraph Cloud["AWS Amplify Gen 3 · us-east-1"]
        DB["Managed PostgreSQL and PostGIS"]
        API["Read-only Data API"]
        H["Hosting and bundled scenario packet"]
        DB --> API
    end
    subgraph Client["Public browser"]
        UI["React UI and local map"]
        W["TypeScript simulation worker"]
        UI -->|"Run or compare"| W
        W -->|"Rank and explain"| UI
    end
    V -->|"Migrations and reviewed rows"| DB
    V -->|"Pinned packet and imagery clips"| H
    H --> UI
    API -->|"Optional evidence details"| UI
```

| Layer | Implementation |
|---|---|
| Public client | React, TypeScript, and Vite. Use a simple schematic during Phase 1. In the historical replay add a local GeoJSON map and cropped imagery with visible attribution. Keep a keyboard-accessible list for the same decisions. |
| Domain engine | Pure functions for evidence status, directed graph routing, slot allocation, ranking, and reasons. Output is deterministic for the same packet, engine version, exercise clock, and assumptions. |
| Worker interface | During the local MVP the pure engine can run directly. Move it into a browser Web Worker by historical replay so map interactions stay responsive. Tag requests and discard out-of-date responses when the user moves the clock quickly. |
| Offline GIS preparation | Use Python, GeoPandas/Shapely, and rasterio when processing the historical inputs. Do coordinate and topology work locally. Keep the output small enough for a static testable replay. |
| Amplify Hosting | Publishes the compiled static client and scenario packets. The public experience loads from pinned assets even with the Data API unavailable. Comparable in purpose to Firebase Hosting. |
| Amplify managed PostgreSQL and PostGIS | Stores reviewed spatial evidence, graph edge references, lab windows, and immutable published revisions. Treat it like managed Cloud SQL with PostgreSQL for this mental model. |
| Amplify Data API | Read-only enrichment of an already loaded version through a publishable key. PostgreSQL grants and row-level security enforce which rows visitors can read. |
| Agent Toolkit | Development-time dependency. Use the Amplify skill to configure and deploy the web app, then retain redacted proof of actual use for the contest. |

AWS’s launch notice includes N. Virginia for the new Amplify. Branches have independent data and keys, so seed each deliberately. PostGIS is a supported backend extension. Configure the app and database with the current Amplify Gen 3 docs. [Amplify launch and regions](https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/) · [Database and branch behavior](https://docs.aws.amazon.com/amplify/latest/userguide/backend-database.html) · [Supported extensions](https://docs.aws.amazon.com/amplify/latest/userguide/backend-extensions.html) · [Data access and RLS](https://docs.aws.amazon.com/amplify/latest/userguide/backend-rls.html)

### End-to-end data flow

```mermaid
flowchart TD
    S["Census roads, NOAA imagery, agency notices"] --> I["Clip and normalize inputs"]
    I --> G["Build directed road graph"]
    I --> E["Review evidence-to-edge matches"]
    G --> P["Validate and pin scenario revision"]
    E --> P
    L["Synthetic batches and lab schedule"] --> P
    P --> B["Bundle reviewed public packet"]
    B --> R["Resolve edge states at replay time"]
    R --> X["Evaluate route and lab slots in both worlds"]
    X --> O["Rank crossings and explain batch outcomes"]
```

### Use-case sequence — Compare a crossing

```mermaid
sequenceDiagram
    actor C as Coordinator
    participant UI as Replay UI
    participant W as Simulation worker
    participant A as Evidence API
    C->>UI: Select crossing and exercise time
    UI->>W: Compare both assumptions using pinned packet
    W-->>UI: Return counts, outcomes, and reasons
    UI-->>C: Show available and unavailable consequences
    opt Coordinator requests more source details
        UI->>A: Read the same published scenario revision
        alt Matching revision available
            A-->>UI: Return source details
        else API unavailable or revision differs
            UI->>UI: Keep bundled evidence details
        end
    end
```

## 4. Data contracts, reproducibility, and source handling

### Source inventory

| Input | Ingest and use | Data rule |
|---|---|---|
| [2024 Census TIGER/Line roads](https://www2.census.gov/geo/tiger/TIGER2024/ROADS/) | Pin `tl_2024_37021_roads.zip`. Clip to the scenario corridor and parse driveable classes. Build directed edges and manually check key junctions and bridge approaches. | Roads supply geometry. Use separate records for status and explicitly modeled travel times. Preserve archive vintage and verify grade separation. The [Buncombe product catalog](https://catalog.data.gov/dataset/tiger-line-shapefile-current-county-buncombe-county-nc-all-roads) lists CC0 for the current product. Retain the exact download metadata with the pinned vintage. |
| [NOAA Helene emergency response imagery](https://www.fisheries.noaa.gov/inport/item/73570/full-list) | Cropped images provide inspectable evidence of what was observed. Retain frame or tile ID, capture time where available, footprint, and crop alignment. | NOAA identifies its imagery as CC0. Use NOAA-produced imagery specifically. A visible condition alone cannot confirm a road state. |
| [NCDOT bridge notice](https://www.ncdot.gov/news/press-releases/Pages/2024/2024-12-17-us-70-bridge-swannanoa-reopen.aspx) | Record the dated official announcement and its asserted state. | A planned reopening remains “scheduled” until an appropriate source confirms it. |
| [North Carolina state lab memo](https://slph.dph.ncdhhs.gov/doc/Memo_to_Submitters_Well_water_Testing_schedule_Helene_12112024.pdf) | Source for the configurable exercise rule about test start. | Keep the memo’s institution and dates in the citation. Simulated labs and slots remain synthetic. |

### Core entities

| Entity | Required fields and invariants |
|---|---|
| `ScenarioPacketV1` | `schemaVersion`, `scenarioId`, `revision`, `timeZone`, `defaultReplayAt`, graph, `crossings`, `observations`, `sources`, `batches`, `labs`, `slots`, `rules`. The release manifest additionally carries packet checksum and asset paths. Reject unsupported schema versions and orphan references. |
| `RoadNode`, `RoadEdge` | Stable IDs. Edge has `from`, `to`, `travelSeconds`, a geometry reference, and optional `crossingId`. Non-crossing edges carry an explicit modeled state. Travel seconds must be positive. Two-way segments are stored as two arcs. |
| `Crossing` | Stable ID, label, linked directed edges, and evidence IDs. Apply a what-if to **all** arcs for the crossing in that branch. |
| `Source`, `Observation` | Source ID, URL and data rights. Observation links to the crossing/edges and has type, assertion, observed time when known, available-from time, validity interval where supplied by the fixture, and review state. Store internal draft text separately from public rows. |
| `Batch` | Synthetic ID, pickup node, `collectedAt`, `readyAt`, allowed lab IDs, and capacity units. MVP fixes each batch at one unit and requires the ready time to be at or after collection. Derive its test-start deadline from collection time plus configured duration. |
| `Lab`, `LabSlot` | Lab ID, graph node, modeled intake buffer, and scenario hours. Slot has a UTC test-start time and positive integer capacity. Reject slots outside the configured modeled hours. |
| `EvaluationResult` | Packet revision, engine version, replay clock, workflow assumptions, per-batch route and times, assigned slot or reason, and counts. Each crossing comparison includes both outcomes and batch-level differences. |

Use zoned ISO-8601 timestamps on the wire and integer UTC instants for calculations. Convert to `America/New_York` only for the historical display. Use reviewed stable IDs and keep scenario overrides ephemeral. Tag public assets with an immutable release ID, and reject optional API records whose published revision differs from the loaded packet.

### Publication and integrity

1. Clip road and imagery sources locally. Use a projected CRS for distance-based matching and WGS84 for browser output. Use the same road-edge IDs in PostGIS and the packet.
2. Use PostGIS spatial predicates to nominate nearby road segments. Manually confirm junction topology, bridge approaches, overpasses, and ambiguously matched observations.
3. Load and validate a complete draft. Publish the reviewed rows and immutable revision inside a database transaction. Export the JSON packet from the published revision and checksum the exact output bytes. An app release pins that successful packet, rather than reading “latest” at runtime.
4. Seed and validate the preview branch first. Seed production independently and compare the expected revision and checksum before release. Retain the previous known-good app and packet pair for rollback.

## 5. Simulation design

### Fixed assumptions

Road status is evaluated **as of** the replay clock and held constant for that simulated travel leg. The MVP models one trip per already collected batch, constant travel times, compatible labs, and a lab intake buffer. Batches share lab-slot capacity. Vehicle capacity, pickup tour optimization, and changing traffic are outside the model.

### Evidence resolution and computation

1. Resolve each modeled crossing at time `t`. Ignore evidence that was unavailable at `t`. Use a reviewed and currently valid authoritative status when it is unambiguous. Conflicting current records, missing evidence, expired records, imagery-only observations, and scheduled events yield `unknown`. On static noncandidate road edges, apply the packet’s explicitly modeled state.
2. Set every uncertain crossing to unavailable in the conservative baseline. For each candidate crossing, calculate one available branch and one unavailable branch. Hold every other uncertain crossing unavailable in both.
3. For a branch, calculate shortest path travel time to each allowed lab. For each collected batch, its earliest dispatch is `max(t, readyAt)`. Earliest test availability at a lab is earliest dispatch plus travel time plus that lab’s buffer.
4. Build batch-to-slot eligibility edges. A slot must be at a compatible, reachable lab and its test-start time must lie between earliest test availability and the deadline, inclusive. Expand multi-capacity slots into stable seat IDs for the small MVP. Use deterministic maximum bipartite matching, with stable ordering for batches and slots, to maximize the number assigned. The MVP does not optimize fairness or minimum travel time among equal-count allocations.
5. Rank by `assignedWhenAvailable − assignedWhenUnavailable`. Break ties on stable crossing ID. Report both counts and the gained/lost batch IDs because a tie in counts can still swap assignments. Recomputing with an added road option should never lower the maximum count.
6. Return brief explanatory reason codes. Distinguish `not_yet_collected`, `no_compatible_lab`, `no_route`, `missed_deadline`, `no_eligible_slot`, and `slot_capacity`. If any accessible lab could meet the deadline but its available slots were later, return `no_eligible_slot`. A batch with eligible slots that were assigned elsewhere shows `slot_capacity`.

### Reference fixture for Phase 1

Set exercise time to **10:00** on replay day D. Use integer minutes in this table and convert to seconds in the fixture. The sample deadline calculation uses the 30-hour exercise rule.

| Fixture section | Values |
|---|---|
| Road arcs | Treat these connections as two-way. H1–W 10 min, H2–W 15, H3–E 10, W–D 40, D–E 40, crossing A W–E 10, H1–Q 10, crossing B Q–W 8, E–L1 10, E–L2 12. A and B start unknown. |
| Batches | B1 and B2 at H1, B3 and B4 at H2. All four collected at 05:00 on D−1, giving deadline 11:00 on D. B5 at H3 collected at 04:34 on D−1, deadline 10:34 on D. All are ready by 10:00 and can use either lab. |
| Intake | Both labs have a 5-minute buffer. L1 slots are 10:30 ×1 and 10:40 ×2. L2 slots are 10:45 ×2 and 12:00 ×1. |
| Expected A | Available: **5** assigned. Unavailable: **1** assigned, B5. Priority score **+4**. |
| Expected B | With crossing A held unavailable, B has **1** assigned in both branches. Priority score **0**. |
| Clock change | At 10:20, no batch can use the 10:30, 10:40, or 10:45 slots at their respective labs within its deadline. The 12:00 slot is after all deadlines. Both branches return **0** assignments. |

### Interfaces and suggested repository structure

```text
src/domain/contracts.ts          # Schema, referential integrity, validation
src/domain/evidence.ts           # Resolve state from dated evidence
src/domain/route.ts              # Directed adjacency list and shortest paths
src/domain/allocate.ts           # Capacitated slot eligibility and matching
src/domain/compare.ts            # Baseline, what-if branches, and rank
src/worker/simulation.worker.ts  # Request IDs and worker protocol
src/ui/                          # Scenario, evidence, and batch views
fixtures/                        # Synthetic tests and expected results
public/scenarios/                # Versioned deployable packets and source crops
scripts/geo/                     # Reproducible historical data preparation
migrations/                      # Amplify database changes and access grants
reports/                         # Completed phase checks and evidence
```

| Interface | Contract |
|---|---|
| `validatePacket(input)` | Returns a valid typed packet or structured errors with file paths and field names. |
| `evaluateScenario(packet, replayAt, assumptions)` | Returns assignment results and reasons for one replay. Keep I/O outside the function. |
| `compareCrossing(packet, replayAt, crossingId)` | Returns the available and unavailable results for one crossing, plus the delta. |
| `rankCrossings(packet, replayAt)` | Reuses the conservative result and produces a stable ranking for currently uncertain candidates. |
| `GET /scenarios/{id}/{revision}/scenario.json` | Static, versioned packet route on Hosting. The app reads one pinned revision. |
| Optional evidence read | Filter the published Data API by scenario ID, revision, and source or crossing ID, with a small result limit. Display bundled evidence on timeout, mismatch, or absence. |

## 6. Remaining phases and completion reports

All report paths below are repository-relative. The starter files carry **Pending** status. At the end of a phase, fill in the actual commit, artifacts, commands, observed results, failures, deviations, and the handoff for the next phase. A failed or deferred gate belongs in the report with its consequence.

| Phase | Effort | Build scope | Exit gate and report |
|---|---:|---|---|
| **1 · Local coding today** | 4–6 h | Contracts, fixture, pure simulator, comparison UI, and core checks. | Runs locally against the fixture. Record any deferred execution. `reports/phase-01-local-mvp.md` |
| **2 · AWS and tool setup tomorrow** | 3–5 h | Install remaining tools, configure AWS access and the Toolkit, add the Amplify skill, create a Basic app in `us-east-1`, establish preview, and enable the backend with a smoke fixture. Prepare sources and GIS tooling. | Confirm app plan, region, preview URL, build, database extension, sample read and rejected anonymous mutation, and installation/use evidence. `reports/phase-02-aws-setup.md` |
| **3 · Historical GIS and evidence replay** | 12–14 h | Build the Swannanoa graph and imagery cards. Import reviewed observations, add modeled public-site hubs and labs, export a pinned packet, and deploy the public-app candidate to preview. | Each visible historical claim has a source. Candidate crossings have checked topology. Fixture and historical packets both replay. `reports/phase-03-geospatial-replay.md` |
| **4 · Validation and performance** | 8–10 h | Add held-out fixtures, compare with a manual packet, collect feedback, test quota exposure, and check worker, accessibility, and API failure behavior. | Complete the required technical cases and document the benchmark, sample size, and remaining limitations. `reports/phase-04-validation.md` |
| **5 · Release and submission** | 6–8 h | Deploy the reviewed release, publish the public repo and README, produce the video and Builder Center article, and submit. | Anonymous smoke test passes, final assets resolve, and the submission receipt and launch cost are recorded. `reports/phase-05-release.md` |

### Phase 2 runbook — Tomorrow

1. Install the local runtime, dependencies, Git, Python GIS tools, and a current AWS CLI v2 as needed. Set up an authorized AWS profile. Verify it with `aws sts get-caller-identity` and keep identifying output out of public screenshots.
2. Run `aws configure agent-toolkit` for your coding agent, then `aws agent-toolkit add-skill --skill-name aws-amplify`. Ask the agent to use the skill while configuring the project. Record a redacted installation result and a real use of the skill, tied to a preview deployment or backend change.
3. Confirm `aws amplifygen3 help`. Use the documented Gen 3 preview workflow and verify resource region and **Basic** before proceeding. Commit `amplify.jsonc` and SQL migrations. Keep credentials and local secrets outside the repo.
4. Add the backend. Apply the PostGIS migration and a minimal public-read schema. Verify with the allowed publishable key that one published fixture row is readable, a draft row is invisible, and an anonymous write is rejected.
5. Build and deploy the local fixture to preview. Inspect the same replay at localhost and at the Amplify preview URL. Save profile-free evidence for the report. Keep preview private during development where practical and verify the final production deployment is public and works without login.

[Agent Toolkit CLI](https://docs.aws.amazon.com/cli/latest/reference/agent-toolkit/) · [AWS Amplify skill and deployment](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.html) · [Database extensions](https://docs.aws.amazon.com/amplify/latest/userguide/backend-extensions.html) · [Data API connection](https://docs.aws.amazon.com/amplify/latest/userguide/backend-database-connect.html)

### Validation and release gates

| Area | Required checks |
|---|---|
| Engine | +4/0 fixture, held-out graph, closed/unconfirmed edges, future evidence ignored, stale or conflicting evidence, one-way legs, disconnection, exact cutoff boundary, shared slot capacity, and a later clock with zero assignments. |
| GIS | Confirm graph nodes exist at true joins. Separate overpasses. Mark a crop with missing capture time as incomplete evidence. Verify source-to-edge join and what-if behavior on both road directions. |
| API and privacy | Anonymous read of reviewed public records only. Anonymous writes and draft reads are denied. App stays usable with a timeout, malformed response, or mismatched API revision. No credentials or sensitive data in repo, screenshots, or browser payloads. |
| Usability | Run one keyboard-only pass and one mobile viewport pass. Use text or icons in addition to color for uncertainty. Fire rapid clock changes and verify stale worker results cannot overwrite the current decision. |
| Benchmark | Aim for five testers and one practitioner review. Use two comparable tasks in alternating order, one with the source packet and one with the app. Record participant count, task time, correct call, and wrong clearances. Report prototype findings without claiming real-world samples saved. |
| Ship gate | Public web app, public GitHub repo with README and OSI-approved license, Amplify skill evidence, Builder Center article with 500+ words, one category tag, and a public video under three minutes with the required disclosure and description hashtag. Verify the current Rules tab before publishing. |

**Submission schedule.** The event overview displayed January 15, 2027 at 11:59 p.m. PST. The Rules tab previously displayed a conflicting January 30 date. Use January 14 IST as the internal submission target and confirm the organizer’s current text before release. The planned entry is `#social-good`, with an MIT-licensed original repo. [Event overview](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas) · [Rules](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas?tab=rules) · [OSI MIT license](https://opensource.org/license/mit)

### Cost and operations

Budget **$0/month** within the Amplify Basic allowances. Plan for 5,000 demo sessions at ≤1 MB initial transfer and ≤12 Hosting requests each, about 5 GB and 60,000 requests before repeat loads. Keep the preview and production datasets small and the database out of the normal replay path. The published Basic allowances include 100 GB data transfer, 1 million requests, 5 vCPU-hours for Hosting compute, and 100 BCU-hours per backend. Backend active time and usage must be checked during deployment. Basic resource limits can pause service, so verify live Hosting usage as well as the database-independent replay. [Amplify pricing](https://aws.amazon.com/amplify/pricing/) · [AWS pricing and spend limits](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html)

### Stretch goals after the MVP

- Add a second historical case and validate whether the first-call decision transfers.
- Model pairs of uncertain crossings, including cases that require both to reopen before any batch is affected.
- Add a reviewed second EO modality only when licensing, coverage, and acquisition time are verified.
