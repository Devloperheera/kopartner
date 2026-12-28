/**
 * Post-Sync Migration Script
 *
 * Run AFTER you've done: aws s3 sync s3://kopartner s3://kopartner-prod-2026
 *
 * Commands:
 *   node scripts/migrate_s3_bucket.js update-db     # Update all URLs in DB
 *   node scripts/migrate_s3_bucket.js cleanup-s3    # Delete unused files from NEW bucket
 *   node scripts/migrate_s3_bucket.js cleanup-db    # Delete audit/history table records
 *
 * Add DRY_RUN=true to preview any command.
 */

require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const { S3Client, ListObjectsV2Command, DeleteObjectsCommand } = require("@aws-sdk/client-s3");
const { Sequelize, QueryTypes } = require("sequelize");

// ─── Config ────────────────────────────────────────────────────────────────────

const OLD_BASE_URL = "https://kopartner.s3.ap-south-1.amazonaws.com";
const NEW_BASE_URL = "https://kopartner-prod-2026.s3.ap-south-1.amazonaws.com";

const NEW_BUCKET = "kopartner-prod-2026";
const NEW_REGION = "ap-south-1";
const NEW_ACCESS_KEY = process.env.S3_ACCESS_KEY;
const NEW_SECRET_KEY = process.env.S3_SECRET_KEY;

const DATABASE_URL = process.env.DATABASE_URL;
const DRY_RUN = process.env.DRY_RUN === "true";

function log(msg) {
  console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`);
}

// ─── Command: update-db ────────────────────────────────────────────────────────

async function updateDb() {
  log("=== UPDATE DB URLs ===");
  log(`Old: ${OLD_BASE_URL}`);
  log(`New: ${NEW_BASE_URL}`);
  log(`DRY_RUN: ${DRY_RUN}\n`);

  const sequelize = new Sequelize(DATABASE_URL, { logging: false });
  await sequelize.authenticate();
  log("DB connected.");

  if (DRY_RUN) {
    const [photos] = await sequelize.query(
      `SELECT COUNT(*) as cnt FROM profiles WHERE profile_photo LIKE :p`,
      { replacements: { p: `${OLD_BASE_URL}%` }, type: QueryTypes.SELECT }
    );
    const [docs] = await sequelize.query(
      `SELECT COUNT(*) as cnt FROM user_documents WHERE file_url LIKE :p`,
      { replacements: { p: `${OLD_BASE_URL}%` }, type: QueryTypes.SELECT }
    );
    log(`[DRY RUN] profiles.profile_photo: ${photos.cnt} rows to update`);
    log(`[DRY RUN] user_documents.file_url: ${docs.cnt} rows to update`);
  } else {
    const [r1] = await sequelize.query(
      `UPDATE profiles SET profile_photo = REPLACE(profile_photo, :old, :new) WHERE profile_photo LIKE :p`,
      { replacements: { old: OLD_BASE_URL, new: NEW_BASE_URL, p: `${OLD_BASE_URL}%` } }
    );
    log(`profiles.profile_photo updated: ${r1.affectedRows ?? "done"}`);

    const [r2] = await sequelize.query(
      `UPDATE user_documents SET file_url = REPLACE(file_url, :old, :new) WHERE file_url LIKE :p`,
      { replacements: { old: OLD_BASE_URL, new: NEW_BASE_URL, p: `${OLD_BASE_URL}%` } }
    );
    log(`user_documents.file_url updated: ${r2.affectedRows ?? "done"}`);
  }

  await sequelize.close();
  log("\nDone.");
}

// ─── Command: cleanup-s3 ──────────────────────────────────────────────────────

async function cleanupS3() {
  log("=== CLEANUP NEW BUCKET (delete unused files) ===");
  log(`Bucket: s3://${NEW_BUCKET}`);
  log(`DRY_RUN: ${DRY_RUN}\n`);

  // Get active keys from DB
  const sequelize = new Sequelize(DATABASE_URL, { logging: false });
  await sequelize.authenticate();
  log("DB connected. Getting active keys...");

  const activeKeys = new Set();

  const profiles = await sequelize.query(
    `SELECT profile_photo FROM profiles WHERE profile_photo IS NOT NULL AND profile_photo != ''`,
    { type: QueryTypes.SELECT }
  );
  for (const row of profiles) {
    let key = row.profile_photo;
    if (key.startsWith("http")) key = key.replace(`${NEW_BASE_URL}/`, "").replace(`${OLD_BASE_URL}/`, "");
    if (key && !key.startsWith("http")) activeKeys.add(key);
  }

  const docs = await sequelize.query(
    `SELECT s3_key FROM user_documents WHERE s3_key IS NOT NULL AND s3_key != ''`,
    { type: QueryTypes.SELECT }
  );
  for (const row of docs) {
    if (row.s3_key) activeKeys.add(row.s3_key);
  }

  await sequelize.close();
  log(`Active keys to KEEP: ${activeKeys.size}`);

  // List all keys in new bucket
  const s3 = new S3Client({
    region: NEW_REGION,
    credentials: { accessKeyId: NEW_ACCESS_KEY, secretAccessKey: NEW_SECRET_KEY },
  });

  log("Listing all objects in new bucket...");
  const allKeys = [];
  let token;
  do {
    const res = await s3.send(new ListObjectsV2Command({
      Bucket: NEW_BUCKET,
      ContinuationToken: token,
      MaxKeys: 1000,
    }));
    if (res.Contents) allKeys.push(...res.Contents.map(o => o.Key));
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
    if (allKeys.length % 50000 === 0) log(`  Listed ${allKeys.length} objects...`);
  } while (token);

  log(`Total objects in bucket: ${allKeys.length}`);

  // Find unused keys
  const toDelete = allKeys.filter(key => !activeKeys.has(key));
  log(`Files to DELETE: ${toDelete.length}`);
  log(`Files to KEEP: ${allKeys.length - toDelete.length}`);

  if (DRY_RUN) {
    log("\n[DRY RUN] Sample deletions:");
    toDelete.slice(0, 20).forEach(k => log(`  DEL: ${k}`));
    if (toDelete.length > 20) log(`  ... and ${toDelete.length - 20} more`);
    return;
  }

  // Delete in batches of 1000
  let deleted = 0;
  for (let i = 0; i < toDelete.length; i += 1000) {
    const batch = toDelete.slice(i, i + 1000);
    try {
      await s3.send(new DeleteObjectsCommand({
        Bucket: NEW_BUCKET,
        Delete: { Objects: batch.map(Key => ({ Key })), Quiet: true },
      }));
      deleted += batch.length;
    } catch (err) {
      log(`  ERROR at batch ${i}: ${err.message}`);
    }
    if (deleted % 10000 === 0 || i + 1000 >= toDelete.length) {
      log(`  Deleted: ${deleted}/${toDelete.length}`);
    }
  }

  log(`\nCleanup done. Deleted ${deleted} unused files.`);
}

// ─── Command: cleanup-db ──────────────────────────────────────────────────────

async function cleanupDb() {
  log("=== CLEANUP DB (delete audit/history records) ===");
  log(`DRY_RUN: ${DRY_RUN}\n`);

  const sequelize = new Sequelize(DATABASE_URL, { logging: false });
  await sequelize.authenticate();

  const tables = [
    "profile_photo_history",
  ];

  for (const table of tables) {
    try {
      const [rows] = await sequelize.query(`SELECT COUNT(*) as cnt FROM ${table}`);
      const count = rows[0]?.cnt || 0;
      if (DRY_RUN) {
        log(`[DRY RUN] ${table}: ${count} rows would be deleted`);
      } else {
        await sequelize.query(`DELETE FROM ${table}`);
        log(`${table}: ${count} rows deleted`);
      }
    } catch (err) {
      log(`${table}: ${err.message}`);
    }
  }

  await sequelize.close();
  log("\nDone.");
}

// ─── Entry ─────────────────────────────────────────────────────────────────────

const command = process.argv[2];

switch (command) {
  case "update-db":
    updateDb().catch(e => { console.error(e); process.exit(1); });
    break;
  case "cleanup-s3":
    cleanupS3().catch(e => { console.error(e); process.exit(1); });
    break;
  case "cleanup-db":
    cleanupDb().catch(e => { console.error(e); process.exit(1); });
    break;
  default:
    console.log(`Usage:
  node scripts/migrate_s3_bucket.js update-db     Update DB URLs (old → new bucket)
  node scripts/migrate_s3_bucket.js cleanup-s3    Delete unused files from new bucket
  node scripts/migrate_s3_bucket.js cleanup-db    Delete audit/history table records

Add DRY_RUN=true to preview.

Order of operations:
  1. aws s3 sync s3://kopartner s3://kopartner-prod-2026 --region ap-south-1  (CloudShell)
  2. node scripts/migrate_s3_bucket.js update-db        (Hostinger)
  3. Deploy backend with new S3 config
  4. Delete old bucket from old AWS account
  5. node scripts/migrate_s3_bucket.js cleanup-s3       (Hostinger)
  6. node scripts/migrate_s3_bucket.js cleanup-db       (Hostinger)
`);
}
