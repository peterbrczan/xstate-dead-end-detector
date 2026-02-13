import { createActor } from 'xstate';
import { toggleMachine } from './src/machine.js';

const actor = createActor(toggleMachine).start();

console.log('Initial:', actor.getSnapshot().value);

actor.send({ type: 'TOGGLE' });
console.log('After TOGGLE:', actor.getSnapshot().value);

actor.send({ type: 'TOGGLE' });
console.log('After TOGGLE:', actor.getSnapshot().value);
