import { writeFileSync } from 'node:fs';
import { createActor } from 'xstate';
import { getStateNodes, toDirectedGraph } from 'xstate/graph';

// --- Graph helpers ---

function collectAllNodes(graph) {
  const nodes = [graph];
  for (const child of graph.children || []) {
    nodes.push(...collectAllNodes(child));
  }
  return nodes;
}

function flattenStateValueToIds(value, prefix) {
  const ids = [];
  function walk(val, p) {
    if (typeof val === 'string') {
      ids.push(p ? p + '.' + val : val);
    } else if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val)) {
        const nextPrefix = p ? p + '.' + k : k;
        ids.push(nextPrefix);
        walk(v, nextPrefix);
      }
    }
  }
  walk(value, prefix || undefined);
  return [...new Set(ids)];
}

function buildGraphContext(machine) {
  const graph = toDirectedGraph(machine);
  const nodes = collectAllNodes(graph);
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const rootId = graph.id || '';
  return { graph, nodes, nodeMap, rootId };
}

function getInitialStateIds(machine, rootId) {
  const snapshot = createActor(machine).start().getSnapshot();
  return flattenStateValueToIds(snapshot.value, rootId);
}

function getInitialChildNode(compoundNode) {
  if (!compoundNode.children?.length) return null;
  const initKey =
    compoundNode.stateNode?.config?.initial ??
    compoundNode.stateNode?.initial?.target?.[0]?.key;
  return compoundNode.children.find(
    (c) =>
      c.stateNode?.key === initKey ||
      c.id?.endsWith('.' + initKey)
  ) ?? null;
}

function getOutgoingTargetIds(node) {
  return (node.edges || [])
    .map((e) => e.target?.id)
    .filter(Boolean);
}

function getListenedEvents(node) {
  const events = (node.edges || []).map(
    (e) => e.transition?.eventType || e.label?.text
  );
  return [...new Set(events)].filter(Boolean);
}

function hasOutgoingTransitions(node) {
  const hasEdges = (node.edges || []).length > 0;
  const hasChildEdges = (node.children || []).some(
    (c) => (c.edges || []).length > 0
  );
  return hasEdges || hasChildEdges;
}

// --- Analysis functions ---

/**
 * Finds state nodes that cannot be reached from the initial state.
 * @param { import('xstate').Machine } machine
 * @returns { string[] } State node IDs
 */
export function findUnreachableStates(machine) {
  const { nodes, nodeMap, rootId } = buildGraphContext(machine);
  const initialIds = getInitialStateIds(machine, rootId);
  const reachable = new Set();
  const queue = initialIds.map((id) => nodeMap.get(id)).filter(Boolean);

  while (queue.length) {
    const node = queue.shift();
    if (!node?.id || reachable.has(node.id)) continue;
    reachable.add(node.id);

    const initChild = getInitialChildNode(node);
    if (initChild) queue.push(initChild);

    for (const targetId of getOutgoingTargetIds(node)) {
      const targetNode = nodeMap.get(targetId);
      if (targetNode) queue.push(targetNode);
    }
  }

  return nodes
    .filter((n) => n.id && n.id !== rootId && !reachable.has(n.id))
    .map((n) => n.id);
}

/**
 * Finds unreachable state nodes that have event listeners (orphaned).
 * @param { import('xstate').Machine } machine
 * @returns { { id: string, listenedEvents: string[] }[] }
 */
export function findStatesWithListenersButNoIncoming(machine) {
  const unreachable = findUnreachableStates(machine);
  const unreachableSet = new Set(unreachable);
  const { nodes } = buildGraphContext(machine);

  return nodes
    .filter((n) => n.id && unreachableSet.has(n.id))
    .filter((n) => (n.edges || []).length > 0)
    .map((n) => ({
      id: n.id,
      listenedEvents: getListenedEvents(n),
    }));
}

/**
 * Finds state nodes that have no outgoing transitions (dead ends).
 * @param { import('xstate').Machine } machine
 * @returns { string[] } State node IDs
 */
export function findDeadEndStates(machine) {
  const { nodes } = buildGraphContext(machine);
  return nodes
    .filter((n) => {
      const isFinal = n.stateNode?.type === 'final';
      return !isFinal && !hasOutgoingTransitions(n);
    })
    .map((n) => n.id);
}

/**
 * Finds nested state nodes (IDs containing a dot).
 * @param { import('xstate').Machine } machine
 * @returns { { id: string, depth: number }[] }
 */
export function findNestedStates(machine) {
  const root = machine.root || machine;
  const nodes = getStateNodes(root);
  const nested = nodes.filter((n) => (n.id || '').includes('.'));
  return nested.map((n) => ({
    id: n.id,
    depth: (n.id || '').split('.').length,
  }));
}

/**
 * Finds cycles (loops) in the state machine graph.
 * @param { import('xstate').Machine } machine
 * @returns { string[][] } Arrays of state node IDs forming cycles
 */
export function findCycles(machine) {
  const { nodes } = buildGraphContext(machine);
  const idToTargets = new Map();
  for (const node of nodes) {
    const targets = getOutgoingTargetIds(node);
    if (targets.length) idToTargets.set(node.id, targets);
  }
  return findCyclesInGraph(idToTargets);
}

function findCyclesInGraph(idToTargets) {
  const cycles = [];
  const visited = new Set();
  const recStack = new Set();
  const path = [];
  const seenCycles = new Set();

  function getCycleKey(cycle) {
    return [...new Set(cycle)].sort().join(',');
  }

  function isValidCycle(cycle) {
    for (let i = 0; i < cycle.length - 1; i++) {
      const from = cycle[i];
      const to = cycle[i + 1];
      const targets = idToTargets.get(from) || [];
      if (!targets.includes(to)) return false;
    }
    return true;
  }

  function dfs(nodeId) {
    visited.add(nodeId);
    recStack.add(nodeId);
    path.push(nodeId);

    const targets = idToTargets.get(nodeId) || [];
    for (const targetId of targets) {
      if (!visited.has(targetId)) {
        dfs(targetId);
      } else if (recStack.has(targetId)) {
        const cycleStart = path.indexOf(targetId);
        const cycle = path.slice(cycleStart).concat(targetId);
        if (cycle.length > 1 && isValidCycle(cycle)) {
          const key = getCycleKey(cycle);
          if (!seenCycles.has(key)) {
            seenCycles.add(key);
            cycles.push(cycle);
          }
        }
      }
    }

    path.pop();
    recStack.delete(nodeId);
  }

  for (const nodeId of idToTargets.keys()) {
    if (!visited.has(nodeId)) dfs(nodeId);
  }
  return cycles;
}

// --- Report ---

/**
 * Runs all analyses and logs a report. Optionally writes to a JSON file.
 * @param { import('xstate').Machine } machine
 * @param { { writeToFile?: boolean, reportPath?: string } } options
 * @returns { object } The analysis report object
 */
export function analyzeAndReport(machine, options = {}) {
  const unreachable = findUnreachableStates(machine);
  const statesWithListenersButNoIncoming =
    findStatesWithListenersButNoIncoming(machine);
  const deadEnds = findDeadEndStates(machine);
  const nested = findNestedStates(machine);
  const cycles = findCycles(machine);

  const report = {
    unreachable,
    statesWithListenersButNoIncoming,
    deadEnds,
    nested,
    cycles,
  };

  console.log('\n--- Machine analysis report ---');
  console.log('Unreachable state nodes:', unreachable);
  console.log(
    'States with event listeners but no incoming transitions (orphaned):',
    statesWithListenersButNoIncoming
  );
  console.log('Dead-end (stuck) state nodes:', deadEnds);
  console.log('Nested state nodes:', nested);
  console.log('Loop (cycle) state nodes:', cycles);
  console.log('--------------------------------\n');

  if (options.writeToFile) {
    const path =
      options.reportPath ??
      new URL('../machine-analysis-report.json', import.meta.url)
        .pathname.replace(/^\/([A-Z]:)/, '$1');
    writeFileSync(path, JSON.stringify(report, null, 2), 'utf-8');
  }

  return report;
}
