---
name: xstate
description: XState v5 patterns for state machines and model-based testing. Use when building state machines, actors, or writing tests with createTestModel, getShortestPaths, or getSimplePaths.
---

# XState v5

## Key APIs

**createMachine** - define a state machine:

```javascript
import { createMachine } from 'xstate';

const machine = createMachine({
  id: 'toggle',
  initial: 'inactive',
  states: {
    inactive: { on: { TOGGLE: 'active' } },
    active: { on: { TOGGLE: 'inactive' } },
  },
});
```

**createActor** - run a machine:

```javascript
import { createActor } from 'xstate';

const actor = createActor(machine).start();
actor.send({ type: 'TOGGLE' });
console.log(actor.getSnapshot().value); // 'active'
```

**Context and assign** - mutable context:

```javascript
import { createMachine, assign } from 'xstate';

createMachine({
  context: { count: 0 },
  on: {
    INC: { actions: assign({ count: ({ context }) => context.count + 1 }) },
  },
});
```

## Testing (xstate/graph)

Graph utilities are in `xstate/graph`. Do not use deprecated `@xstate/test`.

**createTestModel** - model-based testing:

```javascript
import { createTestModel } from 'xstate/graph';

const model = createTestModel(machine);
const paths = model.getShortestPaths(); // or model.getSimplePaths()

for (const path of paths) {
  test(path.description, async () => {
    await path.test({
      events: {
        TOGGLE: async () => {
          /* execute in app */
        },
      },
      states: {
        inactive: async () => {
          /* assert */
        },
        active: async () => {
          /* assert */
        },
      },
    });
  });
}
```

**getShortestPaths / getSimplePaths** - path generation without TestModel:

```javascript
import { getShortestPaths, getSimplePaths } from 'xstate/graph';

const paths = getShortestPaths(machine); // minimal paths to each state
const allPaths = getSimplePaths(machine); // exhaustive non-cyclic paths
```

## Events

Events are plain objects: `{ type: 'TOGGLE' }`. Send via `actor.send({ type: 'EVENT_NAME' })`.

## Common Patterns

- **Guards**: `on: { EVENT: { target: 'next', guard: 'isValid' } }` with `guards: { isValid: () => ... }`
- **Entry/exit**: `states: { idle: { entry: 'logEntry', exit: 'logExit', on: { ... } } }`
- **Invoke**: use `invoke` for async actors/services
