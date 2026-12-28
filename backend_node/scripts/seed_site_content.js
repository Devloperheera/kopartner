#!/usr/bin/env node
require('dotenv').config();
const { sequelize } = require('../src/db');
const { seedSiteContentPages } = require('../src/data/siteContentSeed');

async function main() {
  await sequelize.authenticate();
  await seedSiteContentPages(sequelize);
  console.log('Site content seed complete.');
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
