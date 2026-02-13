import { createActor } from 'xstate';
import { describe, it, expect } from 'vitest';
import { webshopMachine } from '../src/webshop-machine.js';

describe('webshop machine', () => {
  it('starts in browse with empty items', () => {
    const actor = createActor(webshopMachine).start();
    expect(actor.getSnapshot().value).toBe('browse');
    expect(actor.getSnapshot().context.items).toEqual([]);
  });

  it('adds product to context in browse', () => {
    const actor = createActor(webshopMachine).start();
    actor.send({ type: 'add.product', id: 'prod-1', quantity: 2 });
    expect(actor.getSnapshot().context.items).toEqual([
      { id: 'prod-1', quantity: 2 },
    ]);
    actor.send({ type: 'add.product', id: 'prod-2', quantity: 1 });
    expect(actor.getSnapshot().context.items).toEqual([
      { id: 'prod-1', quantity: 2 },
      { id: 'prod-2', quantity: 1 },
    ]);
  });

  it('merges quantity when adding same product id', () => {
    const actor = createActor(webshopMachine).start();
    actor.send({ type: 'add.product', id: 'prod-1', quantity: 2 });
    actor.send({ type: 'add.product', id: 'prod-1', quantity: 3 });
    expect(actor.getSnapshot().context.items).toEqual([
      { id: 'prod-1', quantity: 5 },
    ]);
  });

  it('transitions browse → basket → checkout', () => {
    const actor = createActor(webshopMachine).start();
    actor.send({ type: 'add.product', id: 'prod-1', quantity: 1 });
    actor.send({ type: 'go.to.basket' });
    expect(actor.getSnapshot().value).toBe('basket');
    actor.send({ type: 'check.out' });
    expect(actor.getSnapshot().value).toBe('checkout');
  });

  it('transitions basket → browse on back', () => {
    const actor = createActor(webshopMachine).start();
    actor.send({ type: 'go.to.basket' });
    actor.send({ type: 'back' });
    expect(actor.getSnapshot().value).toBe('browse');
  });
});
