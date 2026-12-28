'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // ✅ Check if table exists
    const tables = await queryInterface.showAllTables();
    if (!tables.includes('users')) {
      console.log('⚠️ Users table not found, skipping migration');
      return;
    }

    // ✅ Get existing columns
    const columns = await queryInterface.describeTable('users');
    
    // ✅ All new columns to add
    const newColumns = [
      // Device Info (10 fields)
      { name: 'device_type', type: Sequelize.STRING(20), allowNull: true, defaultValue: null },
      { name: 'device_name', type: Sequelize.STRING(100), allowNull: true, defaultValue: null },
      { name: 'device_id', type: Sequelize.STRING(255), allowNull: true, defaultValue: null },
      { name: 'brand', type: Sequelize.STRING(50), allowNull: true, defaultValue: null },
      { name: 'model', type: Sequelize.STRING(50), allowNull: true, defaultValue: null },
      { name: 'brand_model', type: Sequelize.STRING(100), allowNull: true, defaultValue: null },
      { name: 'os_version', type: Sequelize.STRING(20), allowNull: true, defaultValue: null },
      { name: 'app_version', type: Sequelize.STRING(20), allowNull: true, defaultValue: null },
      { name: 'build_number', type: Sequelize.STRING(20), allowNull: true, defaultValue: null },
      { name: 'locale', type: Sequelize.STRING(20), allowNull: true, defaultValue: 'en-IN' },
      
      // Country & Location (3 fields)
      { name: 'country_code', type: Sequelize.STRING(5), allowNull: true, defaultValue: 'IN' },
      { name: 'country_name', type: Sequelize.STRING(100), allowNull: true, defaultValue: 'India' },
      { name: 'phone_country_code', type: Sequelize.STRING(5), allowNull: true, defaultValue: '+91' },
      
      // Timezone (1 field)
      { name: 'timezone', type: Sequelize.STRING(50), allowNull: true, defaultValue: 'Asia/Kolkata' },
      
      // Battery (2 fields)
      { name: 'battery_level', type: Sequelize.INTEGER, allowNull: true, defaultValue: null },
      { name: 'is_charging', type: Sequelize.BOOLEAN, allowNull: true, defaultValue: null },
      
      // IP & Active (2 fields)
      { name: 'ip_address', type: Sequelize.STRING(45), allowNull: true, defaultValue: null },
      { name: 'last_active_at', type: Sequelize.DATE, allowNull: true, defaultValue: null },
      
      // FCM Token (1 field)
      { name: 'fcm_token', type: Sequelize.STRING(255), allowNull: true, defaultValue: null },
    ];

    // ✅ Add columns one by one
    for (const col of newColumns) {
      if (!columns[col.name]) {
        try {
          await queryInterface.addColumn('users', col.name, {
            type: col.type,
            allowNull: col.allowNull,
            defaultValue: col.defaultValue,
          });
          console.log(`✅ Added column: ${col.name}`);
        } catch (err) {
          console.log(`⚠️ Error adding ${col.name}:`, err.message);
        }
      } else {
        console.log(`⏭️ Column already exists: ${col.name}`);
      }
    }

    console.log('✅ Migration completed successfully!');
  },

  down: async (queryInterface, Sequelize) => {
    const columnsToRemove = [
      'device_type', 'device_name', 'device_id', 'brand', 'model',
      'brand_model', 'os_version', 'app_version', 'build_number', 'locale',
      'country_code', 'country_name', 'phone_country_code',
      'timezone', 'battery_level', 'is_charging',
      'ip_address', 'last_active_at', 'fcm_token'
    ];

    for (const col of columnsToRemove) {
      try {
        await queryInterface.removeColumn('users', col);
        console.log(`✅ Removed column: ${col}`);
      } catch (err) {
        console.log(`⚠️ Error removing ${col}:`, err.message);
      }
    }
  }
};