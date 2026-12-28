'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const qi = queryInterface;
    const sequelize = qi.sequelize;

    await qi.createTable('rebook_discount_settings', {
      id: { type: Sequelize.STRING(36), primaryKey: true },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      discount_percent: { type: Sequelize.DECIMAL(5, 2), allowNull: false, defaultValue: 10 },
      reminder_minutes_before: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 10 },
      reminder_interval_minutes: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1 },
      updated_by: { type: Sequelize.STRING(36), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    }).catch(() => {});

    const [rows] = await sequelize.query('SELECT id FROM rebook_discount_settings LIMIT 1');
    if (!rows || rows.length === 0) {
      await sequelize.query(`
        INSERT INTO rebook_discount_settings
          (id, is_active, discount_percent, reminder_minutes_before, reminder_interval_minutes)
        VALUES (UUID(), 1, 10.00, 10, 1)
      `);
    }

    const addCol = async (table, column, definition) => {
      try {
        const desc = await qi.describeTable(table);
        if (!desc[column]) {
          await qi.addColumn(table, column, definition);
        }
      } catch (e) {
        console.warn(`[rebook-discount] skip ${table}.${column}:`, e.message);
      }
    };

    await addCol('transactions', 'original_amount', {
      type: Sequelize.DECIMAL(10, 2),
      allowNull: true,
    });
    await addCol('transactions', 'discount_percent', {
      type: Sequelize.DECIMAL(5, 2),
      allowNull: true,
    });
    await addCol('transactions', 'discount_amount', {
      type: Sequelize.DECIMAL(10, 2),
      allowNull: true,
    });
    await addCol('transactions', 'rebook_from_booking_id', {
      type: Sequelize.STRING(36),
      allowNull: true,
    });
    await addCol('bookings', 'last_rebook_reminder_at', {
      type: Sequelize.DATE,
      allowNull: true,
    });

    try {
      await qi.addIndex('transactions', ['rebook_from_booking_id'], {
        name: 'idx_txn_rebook_booking',
      });
    } catch (_) {}
  },

  async down(queryInterface) {
    try {
      await queryInterface.removeIndex('transactions', 'idx_txn_rebook_booking');
    } catch (_) {}
    for (const col of ['rebook_from_booking_id', 'discount_amount', 'discount_percent', 'original_amount']) {
      try { await queryInterface.removeColumn('transactions', col); } catch (_) {}
    }
    try { await queryInterface.removeColumn('bookings', 'last_rebook_reminder_at'); } catch (_) {}
    try { await queryInterface.dropTable('rebook_discount_settings'); } catch (_) {}
  },
};
