/**
 * Site Content Service — dynamic About, Policies, FAQ, Contact, Help
 */

const { Op } = require('sequelize');
const { SiteContentPage } = require('../../models');
const { BadRequestError, NotFoundError } = require('../errors');

const ALLOWED_SLUGS = new Set([
  'about',
  'privacy',
  'terms',
  'refund',
  'code-of-conduct',
  'faq',
  'contact',
  'help',
]);

const SLUG_ALIASES = {
  'code_of_conduct': 'code-of-conduct',
};

function normalizeSlug(slug) {
  const key = String(slug || '').trim().toLowerCase();
  return SLUG_ALIASES[key] || key;
}

function serializePage(row) {
  const page = row?.toJSON ? row.toJSON() : row;
  return {
    id: page.id,
    slug: page.slug,
    title: page.title,
    subtitle: page.subtitle,
    meta_line: page.meta_line,
    page_type: page.page_type,
    content_html: page.content_html,
    content_json: page.content_json,
    is_published: page.is_published,
    updated_at: page.updated_at,
  };
}

class SiteContentService {
  async listPages() {
    const rows = await SiteContentPage.findAll({
      order: [['slug', 'ASC']],
    });
    return rows.map(serializePage);
  }

  async getPublicPage(slug) {
    const normalized = normalizeSlug(slug);
    if (!ALLOWED_SLUGS.has(normalized)) {
      throw new NotFoundError('Page not found');
    }

    const page = await SiteContentPage.findOne({
      where: { slug: normalized, is_published: true },
    });

    if (!page) throw new NotFoundError('Page not found');
    return serializePage(page);
  }

  async getAdminPage(slug) {
    const normalized = normalizeSlug(slug);
    const page = await SiteContentPage.findOne({ where: { slug: normalized } });
    if (!page) throw new NotFoundError('Page not found');
    return serializePage(page);
  }

  async updatePage(slug, payload, adminId = null) {
    const normalized = normalizeSlug(slug);
    const page = await SiteContentPage.findOne({ where: { slug: normalized } });
    if (!page) throw new NotFoundError('Page not found');

    const allowed = ['title', 'subtitle', 'meta_line', 'content_html', 'content_json', 'is_published'];
    const patch = {};
    for (const key of allowed) {
      if (payload[key] !== undefined) patch[key] = payload[key];
    }

    if (patch.title !== undefined && !String(patch.title).trim()) {
      throw new BadRequestError('Title is required');
    }

    patch.updated_by = adminId;
    patch.updated_at = new Date();
    await page.update(patch);
    return serializePage(page);
  }
}

module.exports = new SiteContentService();
