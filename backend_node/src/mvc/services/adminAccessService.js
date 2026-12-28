/**
 * Admin Access Service - admin users, roles and permissions.
 *
 * Rules that keep staff from raising their own access:
 * - nobody can give a permission they do not hold themselves
 * - nobody can change their own role or account from here
 * - super admins cannot be created, changed or removed from here
 */

const crypto = require('crypto');
const { Op } = require('sequelize');
const { settings } = require('../config');
const { sequelize } = require('../../db');
const { Admin, AdminRole } = require('../../models');
const { hashPassword, verifyPassword, createAccessToken, assertStrongPassword } = require('../utils/security');
const { ADMIN_PERMISSION_MODULES, normalizePermissions } = require('../constants/adminPermissions');
const { sendEmail, buildAdminInviteEmail, buildAdminRoleChangedEmail } = require('../utils/email');
const { BadRequestError, ConflictError, ForbiddenError, NotFoundError } = require('../errors');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ADMIN_LOGIN_PATH = '/KoPartnerAdmin';

const adminLoginUrl = () => `${String(settings.FRONTEND_URL).replace(/\/+$/, '')}${ADMIN_LOGIN_PATH}`;

/** 14 characters without look-alikes (0/O, 1/l/I), with every character class present */
function generateTempPassword() {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '@#%*'];
  const all = sets.join('');
  const chars = sets.map((s) => s[crypto.randomInt(s.length)]);
  while (chars.length < 14) chars.push(all[crypto.randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

const holdsAll = (actor, permissions) =>
  actor.is_super_admin || permissions.every((p) => actor.permissionSet.has(p));

const serializeRole = (role, actor, userCount = 0) => {
  const permissions = normalizePermissions(role.permissions);
  return {
    id: role.id,
    name: role.name,
    description: role.description,
    permissions,
    user_count: userCount,
    created_at: role.created_at,
    updated_at: role.updated_at,
    can_manage: role.id !== actor.role_id && holdsAll(actor, permissions),
  };
};

class AdminAccessService {
  // ---------- CURRENT ADMIN ----------
  me(actor) {
    return {
      id: actor.id,
      name: actor.name,
      email: actor.email,
      is_super_admin: actor.is_super_admin,
      role_name: actor.role_name,
      permissions: actor.permissions,
      must_change_password: actor.must_change_password,
    };
  }

  async changeOwnPassword(actor, data) {
    const admin = await Admin.findByPk(actor.id);
    if (!verifyPassword(String(data.current_password || ''), admin.hashed_password)) {
      throw new BadRequestError('Current password is wrong.', 'WRONG_PASSWORD');
    }
    assertStrongPassword(data.new_password);
    if (verifyPassword(data.new_password, admin.hashed_password)) {
      throw new BadRequestError('New password must be different from the current one.', 'SAME_PASSWORD');
    }
    await admin.update({
      hashed_password: hashPassword(data.new_password),
      must_change_password: false,
      password_changed_at: new Date(),
      updated_at: new Date(),
    });
    // Older tokens stop working, so this session needs a new one
    return { access_token: createAccessToken(admin.id, 'admin') };
  }

  permissionCatalog() {
    return ADMIN_PERMISSION_MODULES;
  }

  // ---------- ROLES ----------
  async listRoles(actor) {
    const [roles, counts] = await Promise.all([
      AdminRole.findAll({ order: [['name', 'ASC']] }),
      Admin.findAll({
        attributes: ['role_id', [sequelize.fn('COUNT', sequelize.col('id')), 'total']],
        where: { role_id: { [Op.ne]: null } },
        group: ['role_id'],
        raw: true,
      }),
    ]);
    const byRole = new Map(counts.map((c) => [c.role_id, Number(c.total)]));
    return roles.map((r) => serializeRole(r, actor, byRole.get(r.id) || 0));
  }

  async _validateRoleInput(actor, data, currentId = null) {
    const name = String(data.name || '').trim();
    if (name.length < 2 || name.length > 60) {
      throw new BadRequestError('Role name must be 2 to 60 characters.', 'INVALID_ROLE_NAME');
    }
    if (name.toLowerCase() === 'super admin') {
      throw new BadRequestError('"Super Admin" is reserved. Choose another name.', 'INVALID_ROLE_NAME');
    }
    const permissions = normalizePermissions(data.permissions);
    if (!permissions.length) {
      throw new BadRequestError('Select at least one permission.', 'NO_PERMISSIONS');
    }
    if (!holdsAll(actor, permissions)) {
      throw new ForbiddenError('You can only give permissions that you have yourself.', 'PERMISSION_DENIED');
    }
    const clash = await AdminRole.findOne({
      where: { name, ...(currentId ? { id: { [Op.ne]: currentId } } : {}) },
    });
    if (clash) throw new ConflictError('A role with this name already exists.', 'ROLE_EXISTS');
    return { name, description: String(data.description || '').trim().slice(0, 255) || null, permissions };
  }

  async _manageableRole(actor, roleId) {
    const role = await AdminRole.findByPk(String(roleId || ''));
    if (!role) throw new NotFoundError('Role not found.', 'ROLE_NOT_FOUND');
    if (role.id === actor.role_id) {
      throw new ForbiddenError('You cannot change your own role.', 'PERMISSION_DENIED');
    }
    if (!holdsAll(actor, normalizePermissions(role.permissions))) {
      throw new ForbiddenError('This role has more access than you do.', 'PERMISSION_DENIED');
    }
    return role;
  }

  async createRole(actor, data) {
    const values = await this._validateRoleInput(actor, data);
    const role = await AdminRole.create({ ...values, created_by: String(actor.id) });
    return serializeRole(role, actor);
  }

  async updateRole(actor, roleId, data) {
    const role = await this._manageableRole(actor, roleId);
    const values = await this._validateRoleInput(actor, data, role.id);
    await role.update({ ...values, updated_at: new Date() });
    return serializeRole(role, actor, await Admin.count({ where: { role_id: role.id } }));
  }

  async deleteRole(actor, roleId) {
    const role = await this._manageableRole(actor, roleId);
    const inUse = await Admin.count({ where: { role_id: role.id } });
    if (inUse) {
      throw new ConflictError(`${inUse} admin user(s) have this role. Give them another role first.`, 'ROLE_IN_USE');
    }
    await role.destroy();
  }

  // ---------- ADMIN USERS ----------
  async listAdmins(actor) {
    const [admins, roles] = await Promise.all([
      Admin.findAll({ order: [['is_super_admin', 'DESC'], ['created_at', 'DESC']] }),
      AdminRole.findAll(),
    ]);
    const roleById = new Map(roles.map((r) => [r.id, r]));
    return admins.map((a) => this._serializeAdmin(a, roleById.get(a.role_id), actor));
  }

  _serializeAdmin(admin, role, actor) {
    return {
      id: admin.id,
      name: admin.name || admin.username,
      email: admin.email,
      is_super_admin: Boolean(admin.is_super_admin),
      role_id: role?.id || null,
      role_name: admin.is_super_admin ? 'Super Admin' : role?.name || null,
      is_active: Boolean(admin.is_active),
      must_change_password: Boolean(admin.must_change_password),
      last_login: admin.last_login,
      created_at: admin.created_at,
      can_manage: !admin.is_super_admin
        && Number(admin.id) !== Number(actor.id)
        && holdsAll(actor, normalizePermissions(role?.permissions)),
    };
  }

  async _manageableAdmin(actor, adminId) {
    const admin = await Admin.findByPk(adminId);
    if (!admin) throw new NotFoundError('Admin user not found.', 'ADMIN_NOT_FOUND');
    if (admin.is_super_admin) {
      throw new ForbiddenError('Super admin accounts cannot be changed here.', 'PERMISSION_DENIED');
    }
    if (Number(admin.id) === Number(actor.id)) {
      throw new ForbiddenError('You cannot change your own account here.', 'PERMISSION_DENIED');
    }
    const role = admin.role_id ? await AdminRole.findByPk(admin.role_id) : null;
    if (!holdsAll(actor, normalizePermissions(role?.permissions))) {
      throw new ForbiddenError('This admin has more access than you do.', 'PERMISSION_DENIED');
    }
    return { admin, role };
  }

  /** A role may be assigned by anyone who holds everything in it, including people who have that same role */
  async _assignableRole(actor, roleId) {
    const role = await AdminRole.findByPk(String(roleId || ''));
    if (!role) throw new BadRequestError('Select a role.', 'ROLE_REQUIRED');
    if (!holdsAll(actor, normalizePermissions(role.permissions))) {
      throw new ForbiddenError('This role has more access than you do.', 'PERMISSION_DENIED');
    }
    return role;
  }

  async _sendCredentials(admin, role, password, isReset) {
    const result = await sendEmail(
      admin.email,
      isReset ? 'Your new KoPartner admin password' : 'Your KoPartner admin account',
      buildAdminInviteEmail({
        name: admin.name, roleName: role?.name, email: admin.email, password, loginUrl: adminLoginUrl(), isReset,
      })
    );
    return Boolean(result?.success);
  }

  async createAdmin(actor, data) {
    const name = String(data.name || '').trim();
    const email = String(data.email || '').trim().toLowerCase();
    if (name.length < 2 || name.length > 100) {
      throw new BadRequestError('Name must be 2 to 100 characters.', 'INVALID_NAME');
    }
    if (!EMAIL_PATTERN.test(email) || email.length > 100) {
      throw new BadRequestError('Enter a valid email address.', 'INVALID_EMAIL');
    }
    const role = await this._assignableRole(actor, data.role_id);
    if (await Admin.findOne({ where: { [Op.or]: [{ email }, { username: email }] } })) {
      throw new ConflictError('An admin user with this email already exists.', 'ADMIN_EXISTS');
    }

    const password = generateTempPassword();
    const admin = await Admin.create({
      name,
      email,
      username: email.length <= 50 ? email : `admin-${crypto.randomUUID()}`,
      hashed_password: hashPassword(password),
      role_id: role.id,
      is_super_admin: false,
      is_active: true,
      must_change_password: true,
      created_by: String(actor.id),
    });
    const emailSent = await this._sendCredentials(admin, role, password, false);
    return { admin: this._serializeAdmin(admin, role, actor), email_sent: emailSent };
  }

  async updateAdmin(actor, adminId, data) {
    const { admin, role: oldRole } = await this._manageableAdmin(actor, adminId);
    const updates = {};
    if (data.name !== undefined) {
      const name = String(data.name || '').trim();
      if (name.length < 2 || name.length > 100) {
        throw new BadRequestError('Name must be 2 to 100 characters.', 'INVALID_NAME');
      }
      updates.name = name;
    }
    if (data.is_active !== undefined) updates.is_active = data.is_active === true;

    let role = oldRole;
    if (data.role_id !== undefined && data.role_id !== admin.role_id) {
      role = await this._assignableRole(actor, data.role_id);
      updates.role_id = role.id;
    }
    await admin.update({ ...updates, updated_at: new Date() });

    let emailSent = null;
    if (updates.role_id) {
      const result = await sendEmail(
        admin.email,
        'Your KoPartner admin role has changed',
        buildAdminRoleChangedEmail({
          name: admin.name || admin.username, roleName: role.name, email: admin.email, loginUrl: adminLoginUrl(),
        })
      );
      emailSent = Boolean(result?.success);
    }
    return { admin: this._serializeAdmin(admin, role, actor), email_sent: emailSent };
  }

  /** The stored password is hashed and cannot be sent again, so this always creates a new one */
  async resendCredentials(actor, adminId) {
    const { admin, role } = await this._manageableAdmin(actor, adminId);
    if (!admin.is_active) throw new BadRequestError('Activate this admin user first.', 'ADMIN_DISABLED');
    const password = generateTempPassword();
    await admin.update({
      hashed_password: hashPassword(password),
      must_change_password: true,
      password_changed_at: new Date(),
      reset_otp: null,
      reset_otp_expires: null,
      reset_otp_attempts: 0,
      updated_at: new Date(),
    });
    return { email_sent: await this._sendCredentials(admin, role, password, true) };
  }

  async deleteAdmin(actor, adminId) {
    const { admin } = await this._manageableAdmin(actor, adminId);
    await admin.destroy();
  }
}

module.exports = new AdminAccessService();
