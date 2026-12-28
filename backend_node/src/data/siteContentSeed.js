/**
 * Seed default site content pages from data/site-content files
 */

const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const CONTENT_DIR = path.join(__dirname, 'site-content');

function readHtml(slug) {
  const filePath = path.join(CONTENT_DIR, `${slug}.html`);
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, 'utf8');
}

function readJson(slug) {
  const filePath = path.join(CONTENT_DIR, `${slug}.json`);
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

const PAGE_DEFINITIONS = [
  {
    slug: 'about',
    title: 'About KoPartner',
    subtitle: "India's #1 Professional Social Support Platform",
    meta_line: null,
    page_type: 'html',
    htmlFile: 'about',
  },
  {
    slug: 'privacy',
    title: 'Privacy Policy',
    subtitle: 'Compliant with IT Act, 2000 & IT (Reasonable Security Practices) Rules, 2011',
    meta_line: 'Last Updated: March 2026',
    page_type: 'html',
    htmlFile: 'privacy',
  },
  {
    slug: 'terms',
    title: 'Terms of Service',
    subtitle: 'Please read these terms carefully before using KoPartner',
    meta_line: 'Last Updated: March 2026',
    page_type: 'html',
    htmlFile: 'terms',
  },
  {
    slug: 'refund',
    title: 'Refund Policy',
    subtitle: 'Transparent refund guidelines for all KoPartner services',
    meta_line: 'Last Updated: March 2026',
    page_type: 'html',
    htmlFile: 'refund',
  },
  {
    slug: 'code-of-conduct',
    title: 'Code of Conduct',
    subtitle: 'Professional standards for all KoPartner users',
    meta_line: 'Last Updated: March 2026',
    page_type: 'html',
    htmlFile: 'code_of_conduct',
  },
  {
    slug: 'faq',
    title: 'Frequently Asked Questions',
    subtitle: 'Find answers to common questions about KoPartner',
    meta_line: null,
    page_type: 'faq',
    jsonFile: 'faq',
  },
  {
    slug: 'contact',
    title: 'Contact Us',
    subtitle: "We're here to help! Reach out to us anytime.",
    meta_line: null,
    page_type: 'contact',
    jsonFile: 'contact',
  },
  {
    slug: 'help',
    title: 'How can we help you?',
    subtitle: 'Find answers and get support',
    meta_line: null,
    page_type: 'help',
    jsonFile: 'help',
  },
];

async function seedSiteContentPages(sequelize) {
  const now = new Date();

  for (const def of PAGE_DEFINITIONS) {
    const [rows] = await sequelize.query(
      'SELECT id FROM site_content_pages WHERE slug = ? LIMIT 1',
      { replacements: [def.slug] }
    );
    if (rows.length) continue;

    const content_html = def.htmlFile ? readHtml(def.htmlFile) : null;
    const content_json = def.jsonFile ? readJson(def.jsonFile) : null;

    await sequelize.query(
      `INSERT INTO site_content_pages
        (id, slug, title, subtitle, meta_line, page_type, content_html, content_json, is_published, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, true, ?, ?)`,
      {
        replacements: [
          randomUUID(),
          def.slug,
          def.title,
          def.subtitle,
          def.meta_line,
          def.page_type,
          content_html,
          content_json ? JSON.stringify(content_json) : null,
          now,
          now,
        ],
      }
    );
  }
}

module.exports = { seedSiteContentPages, PAGE_DEFINITIONS };
