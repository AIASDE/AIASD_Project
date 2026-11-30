#!/usr/bin/env node

const { spawnSync } = require('child_process');
const readline = require('readline');

const FR_MAP = {
  '1': { fr: 'FR-01', file: 'tests/auth.test.js', desc: 'FR-01: Authentication & ISA Role Specialization' },
  '01': { fr: 'FR-01', file: 'tests/auth.test.js', desc: 'FR-01: Authentication & ISA Role Specialization' },
  '3': { fr: 'FR-03', file: 'tests/eligibility.test.js', desc: 'FR-03: Donor Eligibility Evaluation' },
  '03': { fr: 'FR-03', file: 'tests/eligibility.test.js', desc: 'FR-03: Donor Eligibility Evaluation' },
  '4': { fr: 'FR-04', file: 'tests/inventory.test.js', desc: 'FR-04 & FR-05: Blood Inventory Management & Tracking' },
  '04': { fr: 'FR-04', file: 'tests/inventory.test.js', desc: 'FR-04 & FR-05: Blood Inventory Management & Tracking' },
  '5': { fr: 'FR-05', file: 'tests/inventory.test.js', desc: 'FR-04 & FR-05: Blood Inventory Management & Tracking' },
  '05': { fr: 'FR-05', file: 'tests/inventory.test.js', desc: 'FR-04 & FR-05: Blood Inventory Management & Tracking' },
  '7': { fr: 'FR-07', file: 'tests/compatibility.test.js', desc: 'FR-07: Blood Compatibility Rules & Matrices' },
  '07': { fr: 'FR-07', file: 'tests/compatibility.test.js', desc: 'FR-07: Blood Compatibility Rules & Matrices' },
  '8': { fr: 'FR-08', file: 'tests/matching.test.js', desc: 'FR-08: Donor Ranking & Privacy Protection' },
  '08': { fr: 'FR-08', file: 'tests/matching.test.js', desc: 'FR-08: Donor Ranking & Privacy Protection' },
  '10': { fr: 'FR-10', file: 'tests/reservations.test.js', desc: 'FR-10 & Part-B Algorithm: reserveAndFulfillBloodRequest' },
  '11': { fr: 'FR-11', file: 'tests/drives.test.js', desc: 'FR-11: Donation Drives & Slot Booking' },
  '12': { fr: 'FR-12', file: 'tests/reports.test.js', desc: 'FR-12: System Reporting, Auditing & CSV Export' },
  'api': { fr: 'API', file: 'tests/api.test.js', desc: 'End-to-End API Routes Integration Test' },
  'all': { fr: 'ALL', file: '', desc: 'All Test Suites' }
};

function runTest(input) {
  if (!input) return;
  const clean = input.trim().toLowerCase().replace(/^fr[-_]?/i, '');

  if (clean === 'q' || clean === 'quit' || clean === 'exit') {
    console.log('Exiting test runner.');
    process.exit(0);
  }

  if (clean === 'all' || clean === 'a') {
    console.log('\n🚀 Running all test suites...\n');
    spawnSync('npx', ['jest', '--runInBand', '--detectOpenHandles', '--forceExit'], { stdio: 'inherit' });
    return;
  }

  const mapping = FR_MAP[clean];
  if (mapping) {
    console.log(`\n🧪 Running tests for ${mapping.desc} (${mapping.file})...\n`);
    spawnSync('npx', ['jest', mapping.file, '--runInBand', '--detectOpenHandles', '--forceExit'], { stdio: 'inherit' });
  } else {
    console.log(`\n🧪 Running tests matching pattern "${input}"...\n`);
    spawnSync('npx', ['jest', '--runInBand', '--detectOpenHandles', '--forceExit', '-t', input], { stdio: 'inherit' });
  }
}

// 1. If arguments are passed on command line (e.g. node test 3 or ./test 10)
const args = process.argv.slice(2);
if (args.length > 0) {
  runTest(args[0]);
  process.exit(0);
}

// 2. Interactive Mode: Just type the number!
console.log(`
============================================================
  🩸 Blood Donation System — Interactive Test Runner
============================================================
  Type any number to run its tests immediately:

   [1]  FR-01: Authentication & ISA Role Specialization
   [3]  FR-03: Donor Eligibility Evaluation
   [4]  FR-04 & FR-05: Blood Inventory Management & Tracking
   [7]  FR-07: Blood Compatibility Rules & Matrices
   [8]  FR-08: Donor Ranking & Privacy Masking
   [10] FR-10: Part-B Atomic Allocation Algorithm
   [11] FR-11: Donation Drives & Slot Booking
   [12] FR-12: System Reporting, Auditing & CSV Export
   [api] E2E API Route Integration Tests
   [all] Run All Test Suites
   [q]   Quit
============================================================
`);

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  prompt: 'Enter number: '
});

rl.prompt();

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (trimmed) {
    runTest(trimmed);
  }
  console.log('\n------------------------------------------------------------');
  rl.prompt();
});

rl.on('close', () => {
  console.log('\nExiting test runner.');
  process.exit(0);
});

