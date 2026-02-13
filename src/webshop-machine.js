import { createMachine, assign } from 'xstate';

function addProductToItems(context, event) {
  const items = [...(context.items || [])];
  const existing = items.find((i) => i.id === event.id);
  if (existing) {
    existing.quantity += event.quantity;
  } else {
    items.push({ id: event.id, quantity: event.quantity });
  }
  return items;
}

export const webshopMachine = createMachine({
  id: 'webshop',
  context: {
    items: [],
  },
  initial: 'browse',
  states: {
    browse: {
      on: {
        'add.product': {
          actions: assign({
            items: ({ context, event }) => addProductToItems(context, event),
          }),
        },
        'go.to.basket': 'basket',
      },
    },
    basket: {
      on: {
        back: 'browse',
        'check.out': 'checkout',
      },
    },
    checkout: {},
  },
});
