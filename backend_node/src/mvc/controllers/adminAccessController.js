/**
 * Admin Access Controller - current admin, admin users, roles and permissions
 */

const service = require('../services/adminAccessService');
const { success, created } = require('../utils/responses');

const handle = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};

const emailNote = (sent, address) =>
  sent ? `Login details sent to ${address}` : `The email to ${address} could not be sent. Use "Send new password" to try again.`;

module.exports = {
  me: handle(async (req, res) => success(res, service.me(req.admin))),
  changeOwnPassword: handle(async (req, res) =>
    success(res, await service.changeOwnPassword(req.admin, req.body || {}), 'Password changed')),
  permissionCatalog: handle(async (_req, res) => success(res, service.permissionCatalog())),

  listRoles: handle(async (req, res) => success(res, await service.listRoles(req.admin))),
  createRole: handle(async (req, res) => created(res, await service.createRole(req.admin, req.body || {}), 'Role created')),
  updateRole: handle(async (req, res) =>
    success(res, await service.updateRole(req.admin, req.params.id, req.body || {}), 'Role updated')),
  deleteRole: handle(async (req, res) => {
    await service.deleteRole(req.admin, req.params.id);
    return success(res, null, 'Role deleted');
  }),

  listAdmins: handle(async (req, res) => success(res, await service.listAdmins(req.admin))),
  createAdmin: handle(async (req, res) => {
    const result = await service.createAdmin(req.admin, req.body || {});
    return created(res, result, `Admin user created. ${emailNote(result.email_sent, result.admin.email)}`);
  }),
  updateAdmin: handle(async (req, res) =>
    success(res, await service.updateAdmin(req.admin, req.params.id, req.body || {}), 'Admin user updated')),
  resendCredentials: handle(async (req, res) => {
    const result = await service.resendCredentials(req.admin, req.params.id);
    return success(res, result, result.email_sent
      ? 'A new password was sent by email'
      : 'The password was reset but the email could not be sent. Please try again.');
  }),
  deleteAdmin: handle(async (req, res) => {
    await service.deleteAdmin(req.admin, req.params.id);
    return success(res, null, 'Admin user deleted');
  }),
};
