'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const addCol = async (table, column, definition) => {
      try {
        const desc = await queryInterface.describeTable(table);
        if (!desc[column]) await queryInterface.addColumn(table, column, definition);
      } catch (e) {
        console.warn(`[service-duration] skip ${table}.${column}:`, e.message);
      }
    };

    await addCol('service_catalog', 'duration_minutes', {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 60,
    });
    await addCol('service_catalog', 'rebook_discount_percent', {
      type: Sequelize.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 10,
    });
    await addCol('service_catalog', 'rebook_reminder_minutes_before', {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 10,
    });
    await addCol('service_catalog', 'rebook_reminder_interval_minutes', {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 1,
    });
  },

  async down(queryInterface) {
    for (const col of [
      'rebook_reminder_interval_minutes',
      'rebook_reminder_minutes_before',
      'rebook_discount_percent',
      'duration_minutes',
    ]) {
      try { await queryInterface.removeColumn('service_catalog', col); } catch (_) {}
    }
  },
};
