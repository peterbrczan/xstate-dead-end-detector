import { writeFileSync } from 'node:fs';
import { createActor } from 'xstate';
import { getStateNodes, toDirectedGraph } from 'xstate/graph';

function stateValueToNodeIds(value, rootId = '') {
  const ids = [];
  function walk(val, prefix) {
    if (typeof val === 'string') {
      ids.push(prefix ? prefix + '.' + val : val);
    } else if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val)) {
        const nextPrefix = prefix ? prefix + '.' + k : k;
        ids.push(nextPrefix);
        walk(v, nextPrefix);
      }
    }
  }
  walk(value, rootId || undefined);
  return [...new Set(ids)];
}

function collectAllNodes(graph) {
  const nodes = [graph];
  for (const child of graph.children || []) {
    nodes.push(...collectAllNodes(child));
  }
  return nodes;
}

export function findUnreachableStates(machine) {
  const graph = toDirectedGraph(machine);
  const nodes = collectAllNodes(graph);
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const rootId = graph.id || '';

  const initialSnapshot = createActor(machine).start().getSnapshot();
  const initialIds = stateValueToNodeIds(initialSnapshot.value, rootId);
  const reachable = new Set();
  const queue = initialIds.map((id) => nodeMap.get(id)).filter(Boolean);

  while (queue.length) {
    const node = queue.shift();
    if (!node?.id || reachable.has(node.id)) continue;
    reachable.add(node.id);

    if (node.children?.length) {
      const initKey =
        node.stateNode?.config?.initial ??
        node.stateNode?.initial?.target?.[0]?.key;
      const initChild = node.children.find(
        (c) =>
          c.stateNode?.key === initKey || c.id?.endsWith('.' + initKey)
      );
      if (initChild) queue.push(initChild);
    }
    for (const edge of node.edges || []) {
      const target = edge.target;
      if (target?.id) {
        const targetNode = nodeMap.get(target.id);
        if (targetNode) queue.push(targetNode);
      }
    }
  }

  return nodes
    .filter((n) => n.id && n.id !== rootId && !reachable.has(n.id))
    .map((n) => n.id);
}

export function findStatesWithListenersButNoIncoming(machine) {
  const unreachable = findUnreachableStates(machine);
  const unreachableSet = new Set(unreachable);

  const graph = toDirectedGraph(machine);
  const nodes = collectAllNodes(graph);

  const orphanedWithListeners = [];
  for (const node of nodes) {
    if (!node.id || !unreachableSet.has(node.id)) continue;
    const hasListeners = (node.edges || []).length > 0;
    if (!hasListeners) continue;

    const listenedEvents = (node.edges || []).map(
      (e) => e.transition?.eventType || e.label?.text
    );
    orphanedWithListeners.push({
      id: node.id,
      listenedEvents: [...new Set(listenedEvents)].filter(Boolean),
    });
  }
  return orphanedWithListeners;
}

export function findDeadEndStates(machine) {
  const graph = toDirectedGraph(machine);
  const nodes = collectAllNodes(graph);
  const deadEnds = [];
  for (const node of nodes) {
    const isFinal = node.stateNode?.type === 'final';
    const hasOutgoing = (node.edges || []).length > 0;
    const hasChildTransitions = (node.children || []).some(
      (c) => (c.edges || []).length > 0
    );
    if (!isFinal && !hasOutgoing && !hasChildTransitions) {
      deadEnds.push(node.id);
    }
  }
  return deadEnds;
}

export function findNestedStates(machine) {
  const root = machine.root || machine;
  const nodes = getStateNodes(root);
  const nested = nodes.filter((n) => (n.id || '').includes('.'));
  return nested.map((n) => ({
    id: n.id,
    depth: (n.id || '').split('.').length,
  }));
}

export function findCycles(machine) {
  const graph = toDirectedGraph(machine);
  const nodes = collectAllNodes(graph);
  const idToTargets = new Map();

  for (const node of nodes) {
    const targets = (node.edges || []).map((e) => e.target?.id).filter(Boolean);
    if (targets.length) {
      idToTargets.set(node.id, targets);
    }
  }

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
    if (!visited.has(nodeId)) {
      dfs(nodeId);
    }
  }
  return cycles;
}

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
