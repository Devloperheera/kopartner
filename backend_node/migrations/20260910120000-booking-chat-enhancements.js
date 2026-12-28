'use strict';

/** Reply, edit, delete, file attachments for booking chat */
module.exports = {
  async up(queryInterface) {
    const table = 'booking_chat_messages';
    const cols = await queryInterface.describeTable(table).catch(() => null);
    if (!cols) return;

    const addCol = async (name, sql) => {
      if (cols[name]) return;
      await queryInterface.sequelize.query(`ALTER TABLE \`${table}\` ADD COLUMN ${sql}`);
    };

    await addCol('reply_to_id', '`reply_to_id` VARCHAR(36) NULL AFTER `sender_id`');
    await addCol('edited_at', '`edited_at` DATETIME NULL AFTER `body`');
    await addCol('deleted_at', '`deleted_at` DATETIME NULL AFTER `edited_at`');
    await addCol('file_name', '`file_name` VARCHAR(255) NULL AFTER `s3_key`');
    await addCol('file_size', '`file_size` INT NULL AFTER `file_name`');
    await addCol('mime_type', '`mime_type` VARCHAR(120) NULL AFTER `file_size`');

    try {
      await queryInterface.sequelize.query(`
        ALTER TABLE \`${table}\`
        MODIFY COLUMN message_type ENUM('text', 'image', 'file') NOT NULL DEFAULT 'text'
      `);
    } catch (e) {
      if (!String(e.message).includes('Duplicate')) {
        // enum may already include file
      }
    }

    try {
      await queryInterface.addIndex(table, ['reply_to_id'], { name: 'idx_chat_reply_to' });
    } catch (e) {
      if (!String(e.message).includes('Duplicate')) throw e;
    }
  },

  async down(queryInterface) {
    // non-destructive — columns kept on rollback
  },
};
