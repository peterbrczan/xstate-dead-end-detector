# Machine Analysis Cheat Sheet

Quick reference for the XState machine analysis utilities. Use this to present or onboard others.

---

## Overview

Static analysis for XState machines that detects unreachable states, orphaned listeners, dead ends, nested structure, and cycles. Uses `xstate/graph` (`toDirectedGraph`, `getStateNodes`) and runs without executing the machine—except to get the initial state.

---

## Entry Point

| Item | Description |
|------|-------------|
| **Script** | `npm run analyze` or `node analyze.js [path] [exportName]` |
| **Default** | Analyzes `./src/webshop-machine.js` (webshopMachine) |
| **Custom** | `node analyze.js ./src/machine.js toggleMachine` |

---

## Analysis Functions

| Function | What it does |
|----------|---------------|
| **findUnreachableStates** | States that cannot be reached from the initial state via any path. Uses BFS from initial state. |
| **findStatesWithListenersButNoIncoming** | Unreachable states that still have event listeners (orphaned). Often indicates a missing transition into that state. |
| **findDeadEndStates** | States with no outgoing transitions (not counting finals). User can get stuck here. |
| **findNestedStates** | All state nodes with IDs containing `.` plus their depth. Useful for understanding hierarchy. |
| **findCycles** | Detects loops in the graph (e.g. A → B → A). Uses DFS with back-edge detection. |
| **analyzeAndReport** | Runs all analyses, logs to console, and optionally writes `machine-analysis-report.json`. |

---

## Report Output

```json
{
  "unreachable": ["machine.foo.bar"],
  "statesWithListenersButNoIncoming": [{ "id": "...", "listenedEvents": [...] }],
  "deadEnds": ["machine.stuck"],
  "nested": [{ "id": "machine.checkout.address", "depth": 3 }],
  "cycles": [["machine.a", "machine.b", "machine.a"]]
}
```

---

## Key Helpers (internal)

| Helper | Purpose |
|--------|---------|
| **buildGraphContext** | Builds `{ graph, nodes, nodeMap, rootId }` from `toDirectedGraph(machine)`. |
| **flattenStateValueToIds** | Converts state value (e.g. `{ checkout: 'address' }`) to full IDs (e.g. `machine.checkout.address`). |
| **getOutgoingTargetIds** | Extracts target state IDs from a node’s edges. |
| **getListenedEvents** | Extracts event types from a node’s outgoing edges. |

---

## Q&A

### Can this be used for any XState 5 or 6 machine?

Yes. It works with any machine created via `createMachine()` from XState v5. XState v6 is the same core; if the graph API is unchanged, it should work there too. No framework-specific code.

### How does it handle spawned actors?

It does not analyze spawned or invoked child machines. Only the top-level machine passed to `analyzeAndReport` is analyzed. To analyze a child machine, import and analyze it separately.

### How does it handle parallel states?

Correctly. Parallel regions produce compound state values like `{ a: 'x', b: 'y' }`. `flattenStateValueToIds` walks both branches, and `toDirectedGraph` includes nodes for each region. Initial state, reachability, and cycles are handled for parallel regions.

### Does it run the machine or use guards?

It starts the machine only once to get the initial state. Guards, actions, and services are not executed. Transitions are inferred from the static graph, so guard conditions are ignored—every transition edge is assumed reachable if its source is reachable.

### What about history states?

History states (shallow/deep) are nodes in the graph. The analysis treats them like normal states. Unreachable or dead-end history states are reported like any other node.

### Can it analyze machines with dynamic state (e.g. from input)?

No. It analyzes the static structure. Dynamic `initial` or states created from input would need the actual machine instance (with resolved input) to be analyzed correctly.

### How are cycles validated?

Each step in a cycle must be a real edge in the graph. `isValidCycle()` checks that every `(from, to)` pair exists in `idToTargets`, so only valid transitions form reported cycles.
