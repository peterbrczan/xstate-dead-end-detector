import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { analyzeAndReport } from './src/machine-analysis.js';

async function loadMachine(modulePath, exportName) {
  const resolved = resolve(process.cwd(), modulePath);
  const mod = await import(pathToFileURL(resolved).href);
  if (exportName) return mod[exportName];
  if (mod.default) return mod.default;
  const keys = Object.keys(mod).filter((k) => !k.startsWith('_'));
  if (keys.length === 1) return mod[keys[0]];
  throw new Error(
    `Multiple exports in ${modulePath}. Pass export name as second argument, e.g. node analyze.js ${modulePath} webshopMachine`
  );
}

const [modulePath = './src/webshop-machine.js', exportName] =
  process.argv.slice(2);
const machine = await loadMachine(modulePath, exportName);
analyzeAndReport(machine, { writeToFile: true });
