/**
 * Site Content Controllers — public + admin
 */

const siteContentService = require('../services/siteContentService');
const { success } = require('../utils/responses');

class SiteContentController {
  async getPublicPage(req, res, next) {
    try {
      const page = await siteContentService.getPublicPage(req.params.slug);
      return success(res, page, 'Page content fetched');
    } catch (error) {
      next(error);
    }
  }
}

class AdminSiteContentController {
  async listPages(req, res, next) {
    try {
      const pages = await siteContentService.listPages();
      return success(res, { pages }, 'Site pages fetched');
    } catch (error) {
      next(error);
    }
  }

  async getPage(req, res, next) {
    try {
      const page = await siteContentService.getAdminPage(req.params.slug);
      return success(res, page, 'Page fetched');
    } catch (error) {
      next(error);
    }
  }

  async updatePage(req, res, next) {
    try {
      const adminId = req.admin?.id || req.user?.id || null;
      const page = await siteContentService.updatePage(req.params.slug, req.body, adminId);
      return success(res, page, 'Page updated successfully');
    } catch (error) {
      next(error);
    }
  }
}

module.exports = {
  siteContentController: new SiteContentController(),
  adminSiteContentController: new AdminSiteContentController(),
};
