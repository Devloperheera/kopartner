/**
 * Authentication Middleware
 * - requireUser: Validates JWT and attaches user to request
 * - requireAdmin: Validates admin access
 */

const { decodeAccessToken } = require('../utils/security');
const { User, Admin, AdminRole } = require('../../models');
const { UnauthorizedError, ForbiddenError } = require('../errors');
const { ALL_ADMIN_PERMISSIONS, normalizePermissions } = require('../constants/adminPermissions');

// Reachable while a temporary password still has to be changed
const PASSWORD_CHANGE_PATHS = new Set(['/me', '/me/password']);

/**
 * Middleware to require authenticated user
 */
async function requireUser(req, _res, next) {
  try {
    // Get token from Authorization header
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedError('Authentication required. Please provide a valid token.');
    }

    // Verify token
    const payload = decodeAccessToken(token);
    
    // Get user from database
    const user = await User.findByPk(payload.sub);
    
    if (!user) {
      throw new UnauthorizedError('User not found');
    }
    
    if (!user.is_active || user.is_deleted) {
      throw new UnauthorizedError('Account is disabled or deleted');
    }

    // Attach user to request
    req.user = user;
    next();
  } catch (error) {
    if (error.message === 'Token expired') {
      next(new UnauthorizedError('Token has expired. Please login again.', 'TOKEN_EXPIRED'));
    } else if (error.message === 'Invalid token') {
      next(new UnauthorizedError('Invalid token. Please login again.', 'INVALID_TOKEN'));
    } else {
      next(error);
    }
  }
}

/**
 * Middleware to require admin access.
 * Reads the admin and role from the database on every request, so disabling an admin,
 * changing a role or resetting a password takes effect immediately.
 */
async function requireAdmin(req, _res, next) {
  try {
    // Get token from Authorization header or query param
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    const resolvedToken = (scheme === 'Bearer' && token) ? token : req.query.token;

    if (!resolvedToken) {
      throw new UnauthorizedError('Admin authentication required.');
    }

    // Verify token
    const payload = decodeAccessToken(resolvedToken);
    
    // Check if user is admin
    if (payload.role !== 'admin') {
      throw new ForbiddenError('Admin access required. You do not have permission.');
    }

    const admin = await Admin.findByPk(payload.sub);
    if (!admin || !admin.is_active) {
      throw new UnauthorizedError('This admin account is disabled.', 'ADMIN_DISABLED');
    }

    // Both values are rounded to whole seconds, so allow a token from the same second as the change
    const changedAt = admin.password_changed_at ? new Date(admin.password_changed_at).getTime() : 0;
    if (changedAt && (payload.iat + 1) * 1000 < changedAt) {
      throw new UnauthorizedError('Password was changed. Please login again.', 'TOKEN_EXPIRED');
    }

    const isSuper = Boolean(admin.is_super_admin);
    const role = !isSuper && admin.role_id ? await AdminRole.findByPk(admin.role_id) : null;
    const permissions = isSuper ? ALL_ADMIN_PERMISSIONS : normalizePermissions(role?.permissions);

    req.admin = {
      ...payload,
      id: admin.id,
      name: admin.name || admin.username,
      email: admin.email,
      is_super_admin: isSuper,
      role_id: role?.id || null,
      role_name: isSuper ? 'Super Admin' : role?.name || null,
      must_change_password: Boolean(admin.must_change_password),
      permissions,
      permissionSet: new Set(permissions),
    };

    if (req.admin.must_change_password && !PASSWORD_CHANGE_PATHS.has(req.path)) {
      throw new ForbiddenError('Set a new password to continue.', 'PASSWORD_CHANGE_REQUIRED');
    }
    next();
  } catch (error) {
    if (error.message === 'Token expired') {
      next(new UnauthorizedError('Admin session expired. Please login again.', 'TOKEN_EXPIRED'));
    } else if (error.message === 'Invalid token') {
      next(new UnauthorizedError('Invalid admin token. Please login again.', 'INVALID_TOKEN'));
    } else {
      next(error);
    }
  }
}

/**
 * Allow the request when the admin holds at least one of the given permissions.
 * Use after requireAdmin.
 */
function can(...permissions) {
  const unknown = permissions.filter((p) => !ALL_ADMIN_PERMISSIONS.includes(p));
  if (!permissions.length || unknown.length) {
    throw new Error(`Unknown admin permission: ${unknown.join(', ') || '(none given)'}`);
  }
  const check = (req, _res, next) => {
    if (permissions.some((p) => req.admin?.permissionSet?.has(p))) return next();
    return next(new ForbiddenError('You do not have permission for this action.', 'PERMISSION_DENIED'));
  };
  check.adminPermissions = permissions;
  return check;
}

/**
 * Optional: Middleware to check if user is a KoPartner
 */
async function requireKoPartner(req, _res, next) {
  try {
    await requireUser(req, _res, () => {});
    
    if (req.user.role !== 'kopartner') {
      throw new ForbiddenError('This action requires a KoPartner account.', 'KOPARTNER_REQUIRED');
    }
    
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = {
  requireUser,
  requireAdmin,
  can,
  requireKoPartner,
};