'use strict';

/**
 * Admin roles and permissions. Safe to run again.
 * Admins that exist before this runs become super admins, so nobody loses access.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = (await queryInterface.showAllTables()).map((t) =>
      String(typeof t === 'string' ? t : t.tableName || t.name).toLowerCase()
    );

    if (!tables.includes('admin_roles')) {
      await queryInterface.createTable('admin_roles', {
        id: { type: Sequelize.STRING(36), primaryKey: true },
        name: { type: Sequelize.STRING(60), allowNull: false, unique: true },
        description: { type: Sequelize.STRING(255), allowNull: true },
        permissions: { type: Sequelize.JSON, allowNull: false },
        created_by: { type: Sequelize.STRING(36), allowNull: true },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      });
    }

    const columns = await queryInterface.describeTable('admins');
    const add = async (name, definition) => {
      if (!columns[name]) await queryInterface.addColumn('admins', name, definition);
    };

    await add('name', { type: Sequelize.STRING(100), allowNull: true });
    await add('role_id', { type: Sequelize.STRING(36), allowNull: true });
    await add('must_change_password', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false });
    await add('password_changed_at', { type: Sequelize.DATE, allowNull: true });
    await add('created_by', { type: Sequelize.STRING(36), allowNull: true });

    // Only on first run: later runs must not promote staff accounts.
    // Added as true so existing rows are super admins from the start, then new rows default to false.
    if (!columns.is_super_admin) {
      await queryInterface.addColumn('admins', 'is_super_admin', {
        type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true,
      });
    }
    await queryInterface.changeColumn('admins', 'is_super_admin', {
      type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false,
    });
  },

  async down(queryInterface) {
    for (const name of ['name', 'role_id', 'must_change_password', 'password_changed_at', 'created_by', 'is_super_admin']) {
      await queryInterface.removeColumn('admins', name);
    }
    await queryInterface.dropTable('admin_roles');
  },
};
