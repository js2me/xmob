#!/usr/bin/env node
import { runCli } from '../dist/cli/index.js';

try {
  await runCli(process.argv.slice(2));
} catch (error) {
  console.error('xmob:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
