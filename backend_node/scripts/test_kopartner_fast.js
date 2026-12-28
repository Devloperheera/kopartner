require('dotenv').config();
const { sequelize } = require('../src/db');
const { QueryTypes } = require('sequelize');

(async () => {
  await sequelize.authenticate();
  let t0 = Date.now();
  const ids = await sequelize.query(
    `SELECT user_id FROM kopartner_profiles
     WHERE profile_activated = 1 AND membership_paid = 1
     ORDER BY rating DESC, user_id ASC LIMIT 13`,
    { type: QueryTypes.SELECT }
  );
  console.log('step1 ids', Date.now() - t0, 'ms', ids.length);

  t0 = Date.now();
  if (ids.length) {
    const rows = await sequelize.query(
      `SELECT u.id, p.name, kp.rating
       FROM users u
       INNER JOIN profiles p ON p.user_id = u.id AND p.profile_completed = 1
       INNER JOIN kopartner_profiles kp ON kp.user_id = u.id
       WHERE u.id IN (:ids) AND u.role = 'kopartner' AND u.is_active = 1 AND u.is_deleted = 0
       ORDER BY kp.rating DESC`,
      { replacements: { ids: ids.map((r) => r.user_id) }, type: QueryTypes.SELECT }
    );
    console.log('step2 detail', Date.now() - t0, 'ms', rows.length);
  }
  await sequelize.close();
})().catch((e) => { console.error(e); process.exit(1); });
