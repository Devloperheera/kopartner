/**
 * S3-to-S3 Migration Script
 *
 * Copies ALL objects from a source S3 bucket to a destination S3 bucket,
 * then updates the database (profiles, profile_photo_history, user_documents)
 * to reflect the new bucket URLs.
 *
 * Usage:
 *   1. Fill in DST config below
 *   2. Run: DRY_RUN=true node migrate_s3_bucket.js
 */

const { S3Client, ListObjectsV2Command, CopyObjectCommand } = require("@aws-sdk/client-s3");
const { Sequelize, QueryTypes } = require("sequelize");

// ─── Config ────────────────────────────────────────────────────────────────────

// Source (current KoPartner bucket — hardcoded)
const SRC_BUCKET = "kopartner";
const SRC_REGION = "ap-south-1";
const SRC_ACCESS_KEY = process.env.SRC_S3_ACCESS_KEY;
const SRC_SECRET_KEY = process.env.SRC_S3_SECRET_KEY;
const SRC_ENDPOINT = "";
const SRC_PUBLIC_BASE_URL = "https://kopartner.s3.ap-south-1.amazonaws.com";

// Destination (fill these in or use .env.migration)
const DST_BUCKET = "kopartner-prod-2026 "
const DST_REGION = "ap-south-1";
const DST_ACCESS_KEY = process.env.DST_S3_ACCESS_KEY;
const DST_SECRET_KEY = process.env.DST_S3_SECRET_KEY;
const DST_ENDPOINT = "";
const DST_PUBLIC_BASE_URL = "https://kopartner.s3.ap-south-1.amazonaws.com";

const DATABASE_URL = process.env.DATABASE_URL;
const DRY_RUN = process.env.DRY_RUN === "true";

// ─── Validation ────────────────────────────────────────────────────────────────

function validateConfig() {
  const required = { DST_BUCKET, DST_ACCESS_KEY, DST_SECRET_KEY, DATABASE_URL };
  const missing = Object.entries(required).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) {
    console.error("Missing required config:", missing.join(", "));
    console.error("Set them in .env.migration or export them in your shell.");
    process.exit(1);
  }
}

// ─── S3 Clients ────────────────────────────────────────────────────────────────

function makeClient(accessKey, secretKey, region, endpoint) {
  const config = {
    credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
    region,
  };
  if (endpoint) config.endpoint = endpoint;
  return new S3Client(config);
}

// ─── S3 Copy ───────────────────────────────────────────────────────────────────

async function listAllKeys(client, bucket) {
  const keys = [];
  let token;
  do {
    const res = await client.send(new ListObjectsV2Command({
      Bucket: bucket,
      ContinuationToken: token,
    }));
    if (res.Contents) keys.push(...res.Contents.map((o) => o.Key));
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token);
  return keys;
}

async function copyAllObjects(srcClient, dstClient) {
  const keys = await listAllKeys(srcClient, SRC_BUCKET);
  console.log(`Found ${keys.length} objects in source bucket [${SRC_BUCKET}]`);

  let copied = 0, failed = 0;
  for (const key of keys) {
    if (DRY_RUN) {
      console.log(`  [DRY-RUN] Would copy: ${key}`);
      copied++;
      continue;
    }
    try {
      await dstClient.send(new CopyObjectCommand({
        Bucket: DST_BUCKET,
        Key: key,
        CopySource: `${SRC_BUCKET}/${encodeURIComponent(key)}`,
      }));
      copied++;
      if (copied % 50 === 0) console.log(`  Copied ${copied}/${keys.length}...`);
    } catch (err) {
      console.error(`  FAILED to copy ${key}:`, err.message);
      failed++;
    }
  }
  console.log(`Copy complete: ${copied} succeeded, ${failed} failed out of ${keys.length}`);
  return keys.length;
}

// ─── URL helpers ───────────────────────────────────────────────────────────────

function buildOldBaseUrl() {
  if (SRC_PUBLIC_BASE_URL) return SRC_PUBLIC_BASE_URL.replace(/\/+$/, "");
  return `https://${SRC_BUCKET}.s3.${SRC_REGION}.amazonaws.com`;
}

function buildNewBaseUrl() {
  if (DST_PUBLIC_BASE_URL) return DST_PUBLIC_BASE_URL.replace(/\/+$/, "");
  return `https://${DST_BUCKET}.s3.${DST_REGION}.amazonaws.com`;
}

// ─── DB Update ─────────────────────────────────────────────────────────────────

async function updateDatabase(sequelize) {
  const oldBase = buildOldBaseUrl();
  const newBase = buildNewBaseUrl();

  if (oldBase === newBase) {
    console.log("Source and destination base URLs are the same — skipping DB update.");
    return;
  }

  console.log(`\nUpdating DB URLs:\n  OLD: ${oldBase}\n  NEW: ${newBase}\n`);

  const updates = [
    { table: "profile_photo_history", column: "s3_url" },
    { table: "user_documents", column: "file_url" },
    { table: "profiles", column: "profile_photo" },
  ];

  for (const { table, column } of updates) {
    if (DRY_RUN) {
      const [rows] = await sequelize.query(
        `SELECT COUNT(*) as cnt FROM ${table} WHERE ${column} LIKE :pattern`,
        { replacements: { pattern: `${oldBase}%` }, type: QueryTypes.SELECT }
      );
      console.log(`  [DRY-RUN] ${table}.${column}: ${rows.cnt} rows would be updated`);
    } else {
      const [, meta] = await sequelize.query(
        `UPDATE ${table} SET ${column} = REPLACE(${column}, :oldBase, :newBase) WHERE ${column} LIKE :pattern`,
        { replacements: { oldBase, newBase, pattern: `${oldBase}%` } }
      );
      const affected = meta.affectedRows ?? meta;
      console.log(`  Updated ${table}.${column}: ${affected} rows`);
    }
  }
}

// ─── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  validateConfig();

  console.log(DRY_RUN ? "=== DRY-RUN MODE (no changes will be made) ===" : "=== LIVE MODE ===");
  console.log(`Source:      ${SRC_BUCKET} (${SRC_REGION})`);
  console.log(`Destination: ${DST_BUCKET} (${DST_REGION})\n`);

  const srcClient = makeClient(SRC_ACCESS_KEY, SRC_SECRET_KEY, SRC_REGION, SRC_ENDPOINT);
  const dstClient = makeClient(DST_ACCESS_KEY, DST_SECRET_KEY, DST_REGION, DST_ENDPOINT);

  // 1. Copy objects
  await copyAllObjects(srcClient, dstClient);

  // 2. Update DB
  const dbUrl = DATABASE_URL.startsWith("mysql+aiomysql://")
    ? DATABASE_URL.replace("mysql+aiomysql://", "mysql://")
    : DATABASE_URL;

  const sequelize = new Sequelize(dbUrl, { logging: false });
  await sequelize.authenticate();
  console.log("\nDB connected.");

  await updateDatabase(sequelize);

  await sequelize.close();
  console.log("\nMigration complete!");
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
