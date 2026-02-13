import { createActor } from 'xstate';
import { toggleMachine } from './src/machine.js';
import { webshopMachine } from './src/webshop-machine.js';

console.log('--- Toggle machine ---');
const toggleActor = createActor(toggleMachine).start();
console.log('Initial:', toggleActor.getSnapshot().value);
toggleActor.send({ type: 'TOGGLE' });
console.log('After TOGGLE:', toggleActor.getSnapshot().value);
toggleActor.send({ type: 'TOGGLE' });
console.log('After TOGGLE:', toggleActor.getSnapshot().value);

console.log('\n--- Webshop machine ---');
const webshopActor = createActor(webshopMachine).start();
console.log(
  'Initial:',
  webshopActor.getSnapshot().value,
  webshopActor.getSnapshot().context
);

webshopActor.send({ type: 'add.product', id: 'prod-1', quantity: 2 });
webshopActor.send({ type: 'add.product', id: 'prod-2', quantity: 1 });
console.log('After adding products:', webshopActor.getSnapshot().context.items);

webshopActor.send({ type: 'go.to.basket' });
webshopActor.send({ type: 'check.out' });
console.log('Checkout sub-state:', webshopActor.getSnapshot().value);

webshopActor.send({ type: 'next' });
console.log('After next (payment):', webshopActor.getSnapshot().value);

webshopActor.send({ type: 'pay' });
console.log('After pay (processing):', webshopActor.getSnapshot().value);

webshopActor.subscribe({
  next(snapshot) {
    if (snapshot.matches({ main: { checkout: 'success' } })) {
      console.log('API success, in success state');
      webshopActor.send({ type: 'done' });
    }
    if (snapshot.matches({ main: { checkout: 'goodbye' } })) {
      console.log('Goodbye!', snapshot.value);
    }
  },
});

setTimeout(() => {}, 200);
