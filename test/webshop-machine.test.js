import { createActor } from 'xstate';
import { describe, it, expect } from 'vitest';
import { webshopMachine } from '../src/webshop-machine.js';

describe('webshop machine', () => {
  it('starts in browse with empty items', () => {
    const actor = createActor(webshopMachine).start();
    expect(actor.getSnapshot().value).toEqual({
      main: 'browse',
      sessionTimer: 'running',
    });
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
    expect(actor.getSnapshot().matches({ main: 'basket' })).toBe(true);
    actor.send({ type: 'check.out' });
    expect(actor.getSnapshot().matches({ main: { checkout: 'address' } })).toBe(
      true
    );
  });

  it('transitions basket → browse on back', () => {
    const actor = createActor(webshopMachine).start();
    actor.send({ type: 'add.product', id: 'prod-1', quantity: 1 });
    actor.send({ type: 'go.to.basket' });
    actor.send({ type: 'back' });
    expect(actor.getSnapshot().matches({ main: 'browse' })).toBe(true);
  });

  it('does not go to basket when cart is empty', () => {
    const actor = createActor(webshopMachine).start();
    actor.send({ type: 'go.to.basket' });
    expect(actor.getSnapshot().matches({ main: 'browse' })).toBe(true);
  });

  it('can get stuck in address <-> review loop', () => {
    const actor = createActor(webshopMachine).start();
    actor.send({ type: 'add.product', id: 'prod-1', quantity: 1 });
    actor.send({ type: 'go.to.basket' });
    actor.send({ type: 'check.out' });
    actor.send({ type: 'review' });
    expect(actor.getSnapshot().matches({ main: { checkout: 'review' } })).toBe(
      true
    );
    actor.send({ type: 'edit.address' });
    expect(actor.getSnapshot().matches({ main: { checkout: 'address' } })).toBe(
      true
    );
    actor.send({ type: 'review' });
    actor.send({ type: 'edit.address' });
    expect(actor.getSnapshot().matches({ main: { checkout: 'address' } })).toBe(
      true
    );
  });

  it('can get stuck in checkout.stuck (dead end)', () => {
    const actor = createActor(webshopMachine).start();
    actor.send({ type: 'add.product', id: 'prod-1', quantity: 1 });
    actor.send({ type: 'go.to.basket' });
    actor.send({ type: 'check.out' });
    actor.send({ type: 'next' });
    actor.send({ type: 'give.up' });
    expect(actor.getSnapshot().matches({ main: { checkout: 'stuck' } })).toBe(
      true
    );
    expect(actor.getSnapshot().value.main).toEqual({ checkout: 'stuck' });
  });

  it('walks full checkout: address → payment → processing → success → goodbye', async () => {
    const actor = createActor(webshopMachine).start();
    actor.send({ type: 'add.product', id: 'prod-1', quantity: 1 });
    actor.send({ type: 'go.to.basket' });
    actor.send({ type: 'check.out' });
    expect(actor.getSnapshot().matches({ main: { checkout: 'address' } })).toBe(
      true
    );

    actor.send({ type: 'next' });
    expect(actor.getSnapshot().matches({ main: { checkout: 'payment' } })).toBe(
      true
    );

    actor.send({ type: 'pay' });
    expect(
      actor.getSnapshot().matches({ main: { checkout: 'processing' } })
    ).toBe(true);

    await new Promise((r) => setTimeout(r, 100));
    expect(
      actor.getSnapshot().matches({ main: { checkout: 'success' } })
    ).toBe(true);

    actor.send({ type: 'done' });
    expect(
      actor.getSnapshot().matches({ main: { checkout: 'goodbye' } })
    ).toBe(true);
  });
});
