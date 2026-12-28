#!/usr/bin/env node
require('dotenv').config();
const { sequelize } = require('../src/db');
const { QueryTypes } = require('sequelize');

async function timed(label, fn) {
  const t0 = Date.now();
  const result = await fn();
  console.log(`${label}: ${Date.now() - t0}ms`, Array.isArray(result) ? `rows=${result.length}` : result);
  return result;
}

async function main() {
  await sequelize.authenticate();

  await timed('FAST subquery LIMIT 13', () => sequelize.query(
    `SELECT u.id, p.name, kp.rating
     FROM (
       SELECT user_id FROM kopartner_profiles
       WHERE profile_activated = 1 AND membership_paid = 1
       ORDER BY rating DESC, user_id ASC
       LIMIT 13 OFFSET 0
     ) top_kp
     INNER JOIN kopartner_profiles kp ON kp.user_id = top_kp.user_id
     INNER JOIN users u ON u.id = top_kp.user_id
       AND u.role = 'kopartner' AND u.is_active = 1 AND u.is_deleted = 0
     INNER JOIN profiles p ON p.user_id = top_kp.user_id AND p.profile_completed = 1
     ORDER BY kp.rating DESC`,
    { type: QueryTypes.SELECT }
  ));

  await sequelize.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
