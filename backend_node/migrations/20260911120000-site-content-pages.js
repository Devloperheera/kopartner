'use strict';

/** Site content pages — About, Policies, FAQ, Contact, Help (admin-editable) */

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('site_content_pages', {
      id: { type: Sequelize.STRING(36), primaryKey: true },
      slug: { type: Sequelize.STRING(80), allowNull: false, unique: true },
      title: { type: Sequelize.STRING(255), allowNull: false },
      subtitle: { type: Sequelize.TEXT, allowNull: true },
      meta_line: { type: Sequelize.STRING(255), allowNull: true },
      page_type: {
        type: Sequelize.ENUM('html', 'faq', 'contact', 'help'),
        allowNull: false,
        defaultValue: 'html',
      },
      content_html: { type: Sequelize.TEXT('long'), allowNull: true },
      content_json: { type: Sequelize.JSON, allowNull: true },
      is_published: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      updated_by: { type: Sequelize.STRING(36), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });

    await queryInterface.addIndex('site_content_pages', ['slug'], { unique: true, name: 'site_content_pages_slug_unique' });
    await queryInterface.addIndex('site_content_pages', ['page_type'], { name: 'site_content_pages_type_idx' });

    const { seedSiteContentPages } = require('../src/data/siteContentSeed');
    await seedSiteContentPages(queryInterface.sequelize);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('site_content_pages');
  },
};
