import { createMachine, assign, fromPromise, fromCallback } from 'xstate';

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

function addToWishlist(context, event) {
  const wishlistItems = [...(context.wishlistItems || [])];
  if (!wishlistItems.some((i) => i.id === event.id)) {
    wishlistItems.push({ id: event.id });
  }
  return wishlistItems;
}

function removeFromWishlist(context, event) {
  return (context.wishlistItems || []).filter((i) => i.id !== event.id);
}

const mockPayApi = fromPromise(async ({ input }) => {
  await new Promise((r) => setTimeout(r, 50));
  if (input.forceError) {
    throw new Error('Payment failed');
  }
  return { orderId: `order-${Date.now()}` };
});

const sessionTickActor = fromCallback(({ sendBack }) => {
  const id = setInterval(() => sendBack({ type: 'TICK' }), 1000);
  return () => clearInterval(id);
});

export const webshopMachine = createMachine({
  id: 'webshop',
  context: {
    items: [],
    wishlistItems: [],
    payError: null,
    sessionSeconds: 0,
  },
  type: 'parallel',
  states: {
    main: {
      initial: 'browse',
      states: {
    browse: {
      on: {
        'add.product': {
          actions: assign({
            items: ({ context, event }) => addProductToItems(context, event),
          }),
        },
        'go.to.basket': {
          target: 'basket',
          guard: ({ context }) => context.items.length > 0,
        },
      },
    },
    basket: {
      on: {
        back: 'browse',
        'check.out': {
          target: 'checkout',
          guard: ({ context }) => context.items.length > 0,
        },
      },
    },
    // UNREACHABLE: No event from browse/basket/checkout leads here - has logic but orphaned
    wishlist: {
      initial: 'viewing',
      states: {
        viewing: {
          on: {
            'add.to.wishlist': {
              actions: assign({
                wishlistItems: ({ context, event }) =>
                  addToWishlist(context, event),
              }),
            },
            'remove.from.wishlist': {
              actions: assign({
                wishlistItems: ({ context, event }) =>
                  removeFromWishlist(context, event),
              }),
            },
            'move.to.basket': 'confirming',
          },
        },
        confirming: {
          on: {
            back: 'viewing',
          },
        },
      },
    },
    checkout: {
      initial: 'address',
      states: {
        address: {
          on: {
            next: 'payment',
            // LOOP: address <-> review creates a cycle
            review: 'review',
          },
        },
        // LOOP: address <-> review creates a cycle; can iterate indefinitely
        review: {
          on: {
            'edit.address': 'address',
            next: 'payment',
          },
        },
        payment: {
          on: {
            pay: 'processing',
            // DEAD END: give.up leads to stuck; stuck has no exits
            'give.up': 'stuck',
          },
        },
        processing: {
          invoke: {
            id: 'payApi',
            src: mockPayApi,
            input: () => ({ forceError: false }),
            onDone: 'success',
            onError: {
              target: 'error',
              actions: assign({
                payError: ({ event }) =>
                  event.error?.message ?? 'Payment failed',
              }),
            },
          },
        },
        success: {
          on: {
            done: 'goodbye',
          },
        },
        error: {
          on: {
            retry: 'processing',
          },
        },
        goodbye: {
          type: 'final',
        },
        // DEAD END: Reachable (payment -> give.up) but no outgoing transitions
        stuck: {},
      },
    },
  },
  },
  sessionTimer: {
      initial: 'running',
      states: {
        running: {
          invoke: { src: sessionTickActor },
          on: {
            TICK: {
              actions: assign({
                sessionSeconds: ({ context }) =>
                  (context.sessionSeconds ?? 0) + 1,
              }),
            },
          },
        },
      },
    },
  }
});
