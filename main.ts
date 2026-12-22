// Sandbox entrypoint: copy the bind receipt to the output directory.
// The live bot in node/bot.mjs runs on the entrant's own machine.
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const botDir = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
try {
  copyFileSync(join(botDir, 'PREDICTED.json'), join(outputDir, 'PREDICTED.json'));
} catch (err) {
  console.error(`bind receipt copy failed: ${(err as Error).message}`);
  process.exit(1);
}
console.log('Axelle Quality Momentum bind receipt copied to output');
