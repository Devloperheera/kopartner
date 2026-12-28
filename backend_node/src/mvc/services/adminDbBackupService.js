/**
 * Full MySQL database backup — server se SQL file banakar admin download kar sakta hai.
 * Default: Node.js streaming export (mysqldump ki zaroorat nahi).
 */

const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const zlib = require('zlib');
const { settings } = require('../../config');
const { sequelize } = require('../../db');
const { BadRequestError, NotFoundError } = require('../errors');

const BACKUP_ROOT = path.join(__dirname, '../../../backups/db');
const JOBS_FILE = path.join(BACKUP_ROOT, 'jobs.json');
const MAX_JOBS = 10;
const ROW_BATCH = 500;
const STALE_JOB_MS = 10 * 60 * 1000;
const runningJobs = new Set();
const activeBackups = new Map();

function parseDatabaseUrl(url) {
  if (!url || /^sqlite:/i.test(url)) {
    throw new BadRequestError('Full DB backup requires a MySQL DATABASE_URL');
  }

  const normalized = url.replace(/^mysql\+pymysql:\/\//i, 'mysql://');
  const parsed = new URL(normalized);
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ''));

  if (!database) {
    throw new BadRequestError('DATABASE_URL must include a database name');
  }

  return {
    host: parsed.hostname || 'localhost',
    port: parsed.port || '3306',
    user: decodeURIComponent(parsed.username || 'root'),
    password: decodeURIComponent(parsed.password || ''),
    database,
  };
}

function escapeIdentifier(name) {
  return `\`${String(name).replace(/`/g, '``')}\``;
}

function sqlValue(value) {
  if (value === null || value === undefined) return 'NULL';
  if (Buffer.isBuffer(value)) return `0x${value.toString('hex')}`;
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (value instanceof Date) {
    return sequelize.escape(value.toISOString().slice(0, 19).replace('T', ' '));
  }
  if (typeof value === 'object') {
    return sequelize.escape(JSON.stringify(value));
  }
  return sequelize.escape(String(value));
}

async function ensureBackupDir() {
  await fsp.mkdir(BACKUP_ROOT, { recursive: true });
}

async function readJobs() {
  await ensureBackupDir();
  try {
    const raw = await fsp.readFile(JOBS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.jobs) ? parsed.jobs : [];
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

async function writeJobs(jobs) {
  await ensureBackupDir();
  await fsp.writeFile(JOBS_FILE, JSON.stringify({ jobs }, null, 2), 'utf8');
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

async function updateJob(jobId, patch) {
  const jobs = await readJobs();
  const index = jobs.findIndex((job) => job.id === jobId);
  if (index === -1) return null;
  jobs[index] = { ...jobs[index], ...patch };
  await writeJobs(jobs);
  return jobs[index];
}

async function pruneOldJobs() {
  const jobs = await readJobs();
  const completed = jobs
    .filter((job) => job.status === 'completed' || job.status === 'failed')
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  if (completed.length <= MAX_JOBS) return;

  const toRemove = completed.slice(MAX_JOBS);
  const removeIds = new Set(toRemove.map((job) => job.id));
  const kept = jobs.filter((job) => !removeIds.has(job.id));

  for (const job of toRemove) {
    if (job.file_path) {
      try {
        await fsp.unlink(job.file_path);
      } catch (_) {
        // ignore missing files
      }
    }
  }

  await writeJobs(kept);
}

function createGzipWriter(filePath) {
  const gzip = zlib.createGzip({ level: 6 });
  const output = fs.createWriteStream(filePath);
  gzip.pipe(output);

  const writeSql = (text) => new Promise((resolve, reject) => {
    const onError = (err) => reject(err);
    gzip.once('error', onError);
    const done = () => {
      gzip.off('error', onError);
      resolve();
    };
    if (!gzip.write(text, 'utf8')) {
      gzip.once('drain', done);
    } else {
      done();
    }
  });

  const finish = () => new Promise((resolve, reject) => {
    gzip.end();
    output.on('finish', resolve);
    output.on('error', reject);
    gzip.on('error', reject);
  });

  const abort = () => {
    gzip.destroy();
    output.destroy();
  };

  return { writeSql, finish, abort };
}

async function markJobCompleted(jobId, filePath) {
  const stat = await fsp.stat(filePath);
  await updateJob(jobId, {
    status: 'completed',
    completed_at: new Date().toISOString(),
    size_bytes: stat.size,
    size_human: formatBytes(stat.size),
    error: null,
    progress_message: null,
  });
  await pruneOldJobs();
}

async function markJobFailed(jobId, filePath, message) {
  if (filePath) {
    try {
      await fsp.unlink(filePath);
    } catch (_) {
      // ignore
    }
  }
  await updateJob(jobId, {
    status: 'failed',
    completed_at: new Date().toISOString(),
    error: message,
    progress_message: null,
  });
}

function isJobStale(job) {
  if (!job || (job.status !== 'pending' && job.status !== 'running')) return false;
  if (runningJobs.has(job.id)) return false;
  const anchor = job.started_at || job.created_at;
  if (!anchor) return true;
  return Date.now() - new Date(anchor).getTime() > STALE_JOB_MS;
}

async function getPrimaryKeyColumn(tableName) {
  const quotedTable = escapeIdentifier(tableName);
  const [keys] = await sequelize.query(`SHOW KEYS FROM ${quotedTable} WHERE Key_name = 'PRIMARY'`);
  if (!keys.length) return null;
  const sorted = [...keys].sort((a, b) => Number(a.Seq_in_index) - Number(b.Seq_in_index));
  if (sorted.length !== 1) return null;
  return sorted[0].Column_name || null;
}

function throwIfCancelled(jobId) {
  if (activeBackups.get(jobId)?.aborted) {
    throw new Error('Backup admin ne cancel kar di');
  }
}

async function exportTableRows(jobId, tableName, quotedTable, total, writer) {
  const pkColumn = await getPrimaryKeyColumn(tableName);
  let exported = 0;

  if (pkColumn) {
    const quotedPk = escapeIdentifier(pkColumn);
    let lastValue = null;

    while (exported < total) {
      throwIfCancelled(jobId);

      const whereClause = lastValue === null
        ? ''
        : ` WHERE ${quotedPk} > ${sqlValue(lastValue)}`;
      const [rows] = await sequelize.query(
        `SELECT * FROM ${quotedTable}${whereClause} ORDER BY ${quotedPk} ASC LIMIT ${ROW_BATCH}`
      );
      if (!rows.length) break;

      const columns = Object.keys(rows[0]);
      const columnList = columns.map((col) => escapeIdentifier(col)).join(', ');
      const valueRows = rows.map((record) => {
        const values = columns.map((col) => sqlValue(record[col]));
        return `(${values.join(',')})`;
      });

      await writer.writeSql(
        `INSERT INTO ${quotedTable} (${columnList}) VALUES\n${valueRows.join(',\n')};\n`
      );

      exported += rows.length;
      lastValue = rows[rows.length - 1][pkColumn];

      if (exported % (ROW_BATCH * 10) === 0 || exported >= total) {
        await updateJob(jobId, {
          progress_message: `${tableName}: ${Math.min(exported, total).toLocaleString('en-IN')} / ${total.toLocaleString('en-IN')} rows`,
        });
      }
    }
    return;
  }

  let offset = 0;
  while (offset < total) {
    throwIfCancelled(jobId);

    const [rows] = await sequelize.query(
      `SELECT * FROM ${quotedTable} LIMIT ${ROW_BATCH} OFFSET ${offset}`
    );
    if (!rows.length) break;

    const columns = Object.keys(rows[0]);
    const columnList = columns.map((col) => escapeIdentifier(col)).join(', ');
    const valueRows = rows.map((record) => {
      const values = columns.map((col) => sqlValue(record[col]));
      return `(${values.join(',')})`;
    });

    await writer.writeSql(
      `INSERT INTO ${quotedTable} (${columnList}) VALUES\n${valueRows.join(',\n')};\n`
    );

    offset += rows.length;
    exported = offset;

    if (offset % (ROW_BATCH * 10) === 0 || offset >= total) {
      await updateJob(jobId, {
        progress_message: `${tableName}: ${Math.min(offset, total).toLocaleString('en-IN')} / ${total.toLocaleString('en-IN')} rows`,
      });
    }
  }
}

async function runNodeSqlBackup(jobId, db, filePath) {
  const writer = createGzipWriter(filePath);
  activeBackups.set(jobId, { aborted: false, writer });

  try {
    await writer.writeSql('-- KoPartner Database Backup\n');
    await writer.writeSql('-- Generated from server via admin panel\n\n');
    await writer.writeSql('SET NAMES utf8mb4;\n');
    await writer.writeSql('SET FOREIGN_KEY_CHECKS=0;\n');
    await writer.writeSql('SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";\n\n');

    const [tables] = await sequelize.query('SHOW FULL TABLES WHERE Table_type = "BASE TABLE"');
    const tableKey = `Tables_in_${db.database}`;

    for (let index = 0; index < tables.length; index += 1) {
      throwIfCancelled(jobId);

      const row = tables[index];
      const tableName = row[tableKey] || Object.values(row)[0];
      const quotedTable = escapeIdentifier(tableName);

      await updateJob(jobId, {
        progress_message: `Server se export: ${index + 1}/${tables.length} table — ${tableName}`,
      });

      const [createRows] = await sequelize.query(`SHOW CREATE TABLE ${quotedTable}`);
      const createSql = createRows[0]['Create Table'];

      await writer.writeSql(`\n-- Table: ${tableName}\n`);
      await writer.writeSql(`DROP TABLE IF EXISTS ${quotedTable};\n`);
      await writer.writeSql(`${createSql};\n\n`);

      const [countRows] = await sequelize.query(`SELECT COUNT(*) AS total FROM ${quotedTable}`);
      const total = Number(countRows[0]?.total || 0);
      if (total === 0) continue;

      await exportTableRows(jobId, tableName, quotedTable, total, writer);
    }

    await writer.writeSql('\nSET FOREIGN_KEY_CHECKS=1;\n');
    await writer.finish();
    await markJobCompleted(jobId, filePath);
    return true;
  } catch (err) {
    writer.abort();
    throw err;
  } finally {
    activeBackups.delete(jobId);
  }
}

function resolveMysqldumpPath() {
  if (process.env.MYSQLDUMP_PATH) return process.env.MYSQLDUMP_PATH;
  if (process.platform === 'win32') {
    const candidates = [
      'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqldump.exe',
      'C:\\Program Files\\MySQL\\MySQL Server 8.4\\bin\\mysqldump.exe',
      'C:\\xampp\\mysql\\bin\\mysqldump.exe',
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return 'mysqldump';
}

function buildDumpArgs(db) {
  return [
    '--host', db.host,
    '--port', String(db.port),
    '--user', db.user,
    '--single-transaction',
    '--quick',
    '--routines',
    '--triggers',
    '--hex-blob',
    '--default-character-set=utf8mb4',
    '--set-gtid-purged=OFF',
    '--no-tablespaces',
    '--column-statistics=0',
    db.database,
  ];
}

async function runMysqldumpBackup(jobId, db, filePath) {
  const mysqldumpPath = resolveMysqldumpPath();

  await updateJob(jobId, {
    progress_message: 'mysqldump se server DB export ho rahi hai...',
  });

  return new Promise((resolve, reject) => {
    const dump = spawn(mysqldumpPath, buildDumpArgs(db), {
      env: { ...process.env, MYSQL_PWD: db.password },
      windowsHide: true,
    });

    const gzip = zlib.createGzip({ level: 6 });
    const output = fs.createWriteStream(filePath);
    let stderr = '';
    let settled = false;

    const finishSuccess = async () => {
      if (settled) return;
      settled = true;
      try {
        await markJobCompleted(jobId, filePath);
        resolve(true);
      } catch (err) {
        reject(err);
      }
    };

    const fail = async (message) => {
      if (settled) return;
      settled = true;
      output.destroy();
      gzip.destroy();
      try {
        dump.kill('SIGKILL');
      } catch (_) {
        // ignore
      }
      reject(new Error(message));
    };

    dump.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    dump.stdout.pipe(gzip).pipe(output);

    dump.on('error', () => {
      fail(`mysqldump start nahi ho paya (${mysqldumpPath})`);
    });

    dump.on('close', (code) => {
      if (code !== 0) {
        fail(stderr.trim() || `mysqldump failed with exit code ${code}`);
      }
    });

    output.on('finish', finishSuccess);
    output.on('error', (err) => fail(err.message || 'Backup file write failed'));
  });
}

async function runBackupJob(jobId) {
  const db = parseDatabaseUrl(settings.DATABASE_URL);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `kopartner_${db.database}_${stamp}.sql.gz`;
  const filePath = path.join(BACKUP_ROOT, filename);
  const useMysqldump = process.env.BACKUP_USE_MYSQLDUMP === 'true';

  runningJobs.add(jobId);
  await updateJob(jobId, {
    status: 'running',
    filename,
    file_path: filePath,
    started_at: new Date().toISOString(),
    progress_message: 'Server se database export shuru ho rahi hai...',
  });

  try {
    if (useMysqldump) {
      await runMysqldumpBackup(jobId, db, filePath);
    } else {
      await runNodeSqlBackup(jobId, db, filePath);
    }
    return true;
  } catch (err) {
    await markJobFailed(jobId, filePath, err.message || 'Backup failed');
    return false;
  } finally {
    runningJobs.delete(jobId);
  }
}

class AdminDbBackupService {
  async listJobs() {
    const jobs = await readJobs();
    return jobs
      .map((job) => this.serializeJob(job))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  async getJob(jobId) {
    const jobs = await readJobs();
    const job = jobs.find((item) => item.id === jobId);
    if (!job) throw new NotFoundError('Backup job not found');
    return this.serializeJob(job);
  }

  serializeJob(job) {
    return {
      id: job.id,
      status: job.status,
      filename: job.filename || null,
      size_bytes: job.size_bytes || 0,
      size_human: job.size_human || (job.size_bytes ? formatBytes(job.size_bytes) : null),
      created_at: job.created_at,
      started_at: job.started_at || null,
      completed_at: job.completed_at || null,
      error: job.error || null,
      progress_message: job.progress_message || null,
      can_download: job.status === 'completed' && !!job.file_path,
    };
  }

  async cancelJob(jobId) {
    const jobs = await readJobs();
    const job = jobs.find((item) => item.id === jobId);
    if (!job) throw new NotFoundError('Backup job not found');
    if (job.status !== 'pending' && job.status !== 'running') {
      throw new BadRequestError('Sirf running ya pending backup cancel ho sakti hai');
    }

    const control = activeBackups.get(jobId);
    if (control) {
      control.aborted = true;
      control.writer?.abort();
    }

    runningJobs.delete(jobId);
    await markJobFailed(jobId, job.file_path, 'Admin ne backup cancel kar di');
    return { cancelled: true, id: jobId };
  }

  async startBackup() {
    const jobs = await readJobs();
    let active = jobs.find((job) => job.status === 'pending' || job.status === 'running');

    if (active && isJobStale(active)) {
      await markJobFailed(active.id, active.file_path, 'Purani backup atki thi — server restart ya process band ho gaya');
      active = null;
    }

    if (active && runningJobs.has(active.id)) {
      throw new BadRequestError('Ek backup pehle se chal rahi hai. Pehle Cancel dabayein ya complete hone ka wait karein.');
    }

    if (active && !runningJobs.has(active.id)) {
      await markJobFailed(active.id, active.file_path, 'Atki hui backup clear kar di — nayi backup shuru ho sakti hai');
    }

    const job = {
      id: crypto.randomUUID(),
      status: 'pending',
      filename: null,
      file_path: null,
      size_bytes: 0,
      created_at: new Date().toISOString(),
      started_at: null,
      completed_at: null,
      error: null,
      progress_message: 'Server se backup queue me hai...',
    };

    jobs.unshift(job);
    await writeJobs(jobs);

    setImmediate(() => {
      runBackupJob(job.id).catch(async (err) => {
        await updateJob(job.id, {
          status: 'failed',
          completed_at: new Date().toISOString(),
          error: err.message || 'Backup failed',
          progress_message: null,
        });
      });
    });

    return this.serializeJob(job);
  }

  async getDownloadStream(jobId) {
    const jobs = await readJobs();
    const job = jobs.find((item) => item.id === jobId);
    if (!job) throw new NotFoundError('Backup job not found');
    if (job.status !== 'completed' || !job.file_path) {
      throw new BadRequestError('Backup abhi download ke liye ready nahi hai');
    }

    try {
      await fsp.access(job.file_path, fs.constants.R_OK);
    } catch (_) {
      throw new NotFoundError('Backup file server par nahi mili');
    }

    const stat = await fsp.stat(job.file_path);
    return {
      stream: fs.createReadStream(job.file_path),
      filename: job.filename || path.basename(job.file_path),
      size: stat.size,
    };
  }

  async deleteJob(jobId, { force = false } = {}) {
    const jobs = await readJobs();
    const index = jobs.findIndex((item) => item.id === jobId);
    if (index === -1) throw new NotFoundError('Backup job not found');

    const job = jobs[index];
    if (job.status === 'running' || job.status === 'pending') {
      if (!force) {
        throw new BadRequestError('Running backup delete nahi ho sakti — pehle Cancel dabayein');
      }
      await this.cancelJob(jobId);
      const refreshed = await readJobs();
      const refreshedIndex = refreshed.findIndex((item) => item.id === jobId);
      if (refreshedIndex === -1) return { deleted: true, id: jobId };
      refreshed.splice(refreshedIndex, 1);
      await writeJobs(refreshed);
      return { deleted: true, id: jobId };
    }

    if (job.file_path) {
      try {
        await fsp.unlink(job.file_path);
      } catch (_) {
        // ignore missing file
      }
    }

    jobs.splice(index, 1);
    await writeJobs(jobs);
    return { deleted: true, id: jobId };
  }
}

module.exports = new AdminDbBackupService();
