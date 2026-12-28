/**
 * Admin full database backup controller
 */

const adminDbBackupService = require('../services/adminDbBackupService');
const { success } = require('../utils/responses');

class AdminDbBackupController {
  async listJobs(req, res, next) {
    try {
      const jobs = await adminDbBackupService.listJobs();
      return success(res, { jobs }, 'Backup jobs fetched');
    } catch (error) {
      next(error);
    }
  }

  async getJob(req, res, next) {
    try {
      const job = await adminDbBackupService.getJob(req.params.id);
      return success(res, job, 'Backup job fetched');
    } catch (error) {
      next(error);
    }
  }

  async startBackup(req, res, next) {
    try {
      const job = await adminDbBackupService.startBackup();
      return success(res, job, 'Database backup start ho gaya');
    } catch (error) {
      next(error);
    }
  }

  async downloadBackup(req, res, next) {
    try {
      const { stream, filename, size } = await adminDbBackupService.getDownloadStream(req.params.id);

      res.setHeader('Content-Type', 'application/gzip');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', size);
      res.setHeader('Cache-Control', 'no-store');

      stream.on('error', (err) => {
        if (!res.headersSent) {
          next(err);
          return;
        }
        res.end();
      });

      stream.pipe(res);
    } catch (error) {
      next(error);
    }
  }

  async deleteJob(req, res, next) {
    try {
      const force = req.query.force === 'true' || req.query.force === '1';
      const result = await adminDbBackupService.deleteJob(req.params.id, { force });
      return success(res, result, 'Backup delete ho gaya');
    } catch (error) {
      next(error);
    }
  }

  async cancelJob(req, res, next) {
    try {
      const result = await adminDbBackupService.cancelJob(req.params.id);
      return success(res, result, 'Backup cancel ho gayi');
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AdminDbBackupController();
