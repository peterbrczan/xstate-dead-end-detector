import { createActor } from 'xstate';
import { createTestModel } from 'xstate/graph';
import { describe, it, expect } from 'vitest';
import { toggleMachine } from '../src/machine.js';

const model = createTestModel(toggleMachine);

describe('toggle machine', () => {
  it('starts in inactive state', () => {
    const actor = createActor(toggleMachine).start();
    expect(actor.getSnapshot().value).toBe('inactive');
  });

  it('transitions to active on TOGGLE', () => {
    const actor = createActor(toggleMachine).start();
    actor.send({ type: 'TOGGLE' });
    expect(actor.getSnapshot().value).toBe('active');
  });

  it('transitions back to inactive on second TOGGLE', () => {
    const actor = createActor(toggleMachine).start();
    actor.send({ type: 'TOGGLE' });
    actor.send({ type: 'TOGGLE' });
    expect(actor.getSnapshot().value).toBe('inactive');
  });

  const paths = model.getShortestPaths();
  for (const path of paths) {
    it(`path: reaches ${JSON.stringify(path.state.value)}`, async () => {
      const actor = createActor(toggleMachine).start();
      await path.test({
        events: {
          TOGGLE: async () => actor.send({ type: 'TOGGLE' }),
        },
        states: {
          inactive: async () =>
            expect(actor.getSnapshot().value).toBe('inactive'),
          active: async () => expect(actor.getSnapshot().value).toBe('active'),
        },
      });
    });
  }
});
