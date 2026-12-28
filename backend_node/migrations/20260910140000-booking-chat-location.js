'use strict';

/** Live / current location sharing in booking chat */
module.exports = {
  async up(queryInterface) {
    const table = 'booking_chat_messages';
    const cols = await queryInterface.describeTable(table).catch(() => null);
    if (!cols) return;

    if (!cols.latitude) {
      await queryInterface.sequelize.query(`
        ALTER TABLE \`${table}\`
        ADD COLUMN \`latitude\` DECIMAL(10, 7) NULL AFTER \`mime_type\`
      `);
    }

    if (!cols.longitude) {
      await queryInterface.sequelize.query(`
        ALTER TABLE \`${table}\`
        ADD COLUMN \`longitude\` DECIMAL(10, 7) NULL AFTER \`latitude\`
      `);
    }

    try {
      await queryInterface.sequelize.query(`
        ALTER TABLE \`${table}\`
        MODIFY COLUMN message_type ENUM('text', 'image', 'file', 'location') NOT NULL DEFAULT 'text'
      `);
    } catch (_) {
      // enum may already include location
    }
  },

  async down() {
    // non-destructive
  },
};
