'use strict';

module.exports = {
  async up(queryInterface) {
    try {
      await queryInterface.addIndex('users', ['is_deleted', 'created_at'], {
        name: 'idx_users_deleted_created',
      });
    } catch (e) {
      if (!String(e.message).includes('Duplicate')) throw e;
    }
    try {
      await queryInterface.addIndex('profiles', ['city'], {
        name: 'idx_profiles_city',
      });
    } catch (e) {
      if (!String(e.message).includes('Duplicate')) throw e;
    }
  },

  async down(queryInterface) {
    try { await queryInterface.removeIndex('users', 'idx_users_deleted_created'); } catch (_) {}
    try { await queryInterface.removeIndex('profiles', 'idx_profiles_city'); } catch (_) {}
  },
};
