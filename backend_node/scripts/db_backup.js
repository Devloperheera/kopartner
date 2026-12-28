#!/usr/bin/env node
/**
 * KoPartner DB Backup Script
 *
 * Dumps the MySQL database and uploads the compressed backup to AWS S3.
 * Uses only packages already in package.json (mysql2, @aws-sdk/client-s3).
 *
 * Usage:
 *   node scripts/db_backup.js
 *
 * Env vars read from .env (same ones already in use by the app):
 *   DATABASE_URL, S3_BUCKET_NAME, S3_ACCESS_KEY, S3_SECRET_KEY, S3_REGION
 */

"use strict";

require("dotenv").config();
const { execSync, spawn } = require("child_process");
const { createReadStream, createWriteStream, existsSync, mkdirSync, unlinkSync } = require("fs");
const { createGzip } = require("zlib");
const path = require("path");
const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");

// ── Config ───────────────────────────────────────────────────────────────────

const log = (msg) => console.log(`[${new Date().toISOString()}] ${msg}`);

/** Parse DATABASE_URL: mysql://user:pass@host:port/dbname */
function parseDbUrl(url) {
  const match = url.match(
    /^mysql(?:\+aiomysql)?:\/\/([^:]+):([^@]+)@([^:]+):(\d+)\/(.+)$/
  );
  if (!match) throw new Error(`Cannot parse DATABASE_URL: ${url}`);
  return {
    user: decodeURIComponent(match[1]),
    password: decodeURIComponent(match[2]),
    host: match[3],
    port: match[4],
    database: match[5],
  };
}

const db = parseDbUrl(process.env.DATABASE_URL);

const S3_BUCKET   = process.env.S3_BUCKET_NAME;
const S3_REGION   = process.env.S3_REGION || "ap-south-1";
const S3_PREFIX   = process.env.S3_BACKUP_PREFIX || "backups/db";

const s3 = new S3Client({
  region: S3_REGION,
  credentials: {
    accessKeyId:     process.env.S3_ACCESS_KEY,
    secretAccessKey: process.env.S3_SECRET_KEY,
  },
});

const BACKUP_DIR = "/tmp/kopartner_backups";
const RETENTION_DAYS = parseInt(process.env.BACKUP_RETENTION_DAYS || "7", 10);

// ── Helpers ──────────────────────────────────────────────────────────────────

function ensureBackupDir() {
  if (!existsSync(BACKUP_DIR)) mkdirSync(BACKUP_DIR, { recursive: true });
}

function buildTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
}

/**
 * Run mysqldump and pipe the output through gzip to a local file.
 * Returns the local file path.
 */
function dumpDatabase(outFile) {
  return new Promise((resolve, reject) => {
    log(`Dumping database '${db.database}' from ${db.host}:${db.port}...`);

    const dumpProcess = spawn("mysqldump", [
      `--host=${db.host}`,
      `--port=${db.port}`,
      `--user=${db.user}`,
      `--password=${db.password}`,
      "--single-transaction",
      "--routines",
      "--triggers",
      "--events",
      "--no-tablespaces",
      "--set-gtid-purged=OFF",
      db.database,
    ]);

    const gzip       = createGzip();
    const writeStream = createWriteStream(outFile);

    dumpProcess.stdout.pipe(gzip).pipe(writeStream);

    dumpProcess.stderr.on("data", (data) => {
      const msg = data.toString().trim();
      // mysqldump writes password warning to stderr — suppress it
      if (!msg.includes("Using a password")) {
        console.error(`[mysqldump stderr] ${msg}`);
      }
    });

    writeStream.on("finish", resolve);
    writeStream.on("error", reject);
    dumpProcess.on("error", reject);
    dumpProcess.on("close", (code) => {
      if (code !== 0) reject(new Error(`mysqldump exited with code ${code}`));
    });
  });
}

/**
 * Upload the gzipped dump to S3.
 */
async function uploadToS3(localFile, s3Key) {
  log(`Uploading to s3://${S3_BUCKET}/${s3Key}...`);

  const stream = createReadStream(localFile);

  await s3.send(
    new PutObjectCommand({
      Bucket:       S3_BUCKET,
      Key:          s3Key,
      Body:         stream,
      ContentType:  "application/gzip",
      StorageClass: "STANDARD_IA",   // cheaper for infrequently accessed backups
    })
  );
}

/**
 * Remove local backup files older than RETENTION_DAYS.
 */
function cleanupOldLocalBackups() {
  try {
    const { readdirSync, statSync } = require("fs");
    const files = readdirSync(BACKUP_DIR).filter((f) =>
      f.startsWith("kopartner_db_") && f.endsWith(".sql.gz")
    );
    const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
    for (const file of files) {
      const filePath = path.join(BACKUP_DIR, file);
      if (statSync(filePath).mtimeMs < cutoff) {
        unlinkSync(filePath);
        log(`Removed old local backup: ${file}`);
      }
    }
  } catch (err) {
    log(`Warning: cleanup failed — ${err.message}`);
  }
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  log("Starting KoPartner database backup...");

  ensureBackupDir();

  const timestamp  = buildTimestamp();
  const backupFile = `kopartner_db_${timestamp}.sql.gz`;
  const localPath  = path.join(BACKUP_DIR, backupFile);
  const s3Key      = `${S3_PREFIX}/${backupFile}`;

  await dumpDatabase(localPath);

  const { statSync } = require("fs");
  const sizeKb = (statSync(localPath).size / 1024).toFixed(1);
  log(`Dump complete. Size: ${sizeKb} KB`);

  await uploadToS3(localPath, s3Key);
  log("S3 upload complete!");

  cleanupOldLocalBackups();

  log("─────────────────────────────────────────");
  log("Backup Summary:");
  log(`  File:    ${backupFile}`);
  log(`  Size:    ${sizeKb} KB`);
  log(`  S3:      s3://${S3_BUCKET}/${s3Key}`);
  log(`  Local:   ${localPath}`);
  log("─────────────────────────────────────────");
  log("Backup completed successfully!");
}

main().catch((err) => {
  log(`ERROR: ${err.message}`);
  process.exit(1);
});
