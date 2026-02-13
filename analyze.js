import { analyzeAndReport } from './src/machine-analysis.js';
import { webshopMachine } from './src/webshop-machine.js';

analyzeAndReport(webshopMachine, { writeToFile: true });
