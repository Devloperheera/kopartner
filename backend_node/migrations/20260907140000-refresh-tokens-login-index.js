'use strict';

module.exports = {
  async up(queryInterface) {
    try {
      await queryInterface.addIndex('refresh_tokens', ['created_at'], {
        name: 'idx_refresh_tokens_created_at',
      });
    } catch (e) {
      if (!String(e.message).includes('Duplicate')) throw e;
    }
  },

  async down(queryInterface) {
    try {
      await queryInterface.removeIndex('refresh_tokens', 'idx_refresh_tokens_created_at');
    } catch (_) {}
  },
};
