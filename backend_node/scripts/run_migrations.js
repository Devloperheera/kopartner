#!/usr/bin/env node
/**
 * Run all Sequelize migrations in backend_node/migrations (sorted by filename).
 * Safe to re-run — each migration handles duplicate index/column errors.
 *
 * Usage (from backend_node):
 *   node scripts/run_migrations.js
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { sequelize } = require('../src/db');

async function main() {
  const dir = path.join(__dirname, '..', 'migrations');
  const files = fs.readdirSync(dir)
    .filter((f) => f.endsWith('.js'))
    .sort();

  console.log(`Connecting to database...`);
  await sequelize.authenticate();
  console.log(`Running ${files.length} migration file(s)...`);

  const qi = sequelize.getQueryInterface();
  const Sequelize = sequelize.constructor;

  for (const file of files) {
    const migration = require(path.join(dir, file));
    if (typeof migration.up !== 'function') continue;
    process.stdout.write(`  → ${file} ... `);
    try {
      await migration.up(qi, Sequelize);
      console.log('OK');
    } catch (err) {
      if (String(err.message).includes('Duplicate')) {
        console.log('SKIP (already applied)');
      } else {
        console.log('FAIL');
        throw err;
      }
    }
  }

  console.log('All migrations completed.');
  await sequelize.close();
}

main().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
