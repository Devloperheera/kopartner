/**
 * Admin Push Notification Service
 * Campaigns, groups, audience filters (country / role / FCM), send + history
 */

console.log('🟣 [SERVICE] Loading adminPushNotificationService...');

const { Op } = require('sequelize');
const {
  User,
  Profile,
  PushNotification,
  PushNotificationHistory,
  PushNotificationGroup,
  PushNotificationGroupMember,
  Notification,
} = require('../../models');
const { BadRequestError, NotFoundError } = require('../errors');
const { getPagination, findAdminSearchUserIds } = require('../utils/helpers');
const { sendMulticast, isFcmConfigured, getFcmStatus } = require('../utils/fcm');

console.log('🟣 [SERVICE] Dependencies loaded');

function parseFilters(raw) {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? raw : {};
}

function parseUserIds(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(Boolean);
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
    } catch {
      return raw.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }
  return [];
}

console.log('🟣 [SERVICE] Helper functions loaded');

class AdminPushNotificationService {
  // ---------- Audience resolution ----------

  /**
   * Build Sequelize where from filter object
   * filters: {
   *   countries: ['IN','US'] | country_codes,
   *   country_names: ['India'],
   *   roles: ['client','kopartner'],
   *   has_fcm: true|false,
   *   device_types: ['android','ios'],
   *   is_active: true,
   *   search: 'phone or name'
   * }
   */
  buildUserWhere(filters = {}, { requireFcmForSend = false } = {}) {
    console.log('🟡 [SERVICE] buildUserWhere called with:', filters);
    const f = parseFilters(filters);
    const where = {
      is_deleted: false,
    };

    if (f.is_active === true || f.is_active === 'true') where.is_active = true;
    if (f.is_active === false || f.is_active === 'false') where.is_active = false;

    const countries = f.countries || f.country_codes || [];
    if (Array.isArray(countries) && countries.length > 0) {
      where.country_code = { [Op.in]: countries.map((c) => String(c).toUpperCase()) };
    }

    const countryNames = f.country_names || [];
    if (Array.isArray(countryNames) && countryNames.length > 0) {
      where.country_name = { [Op.in]: countryNames };
    }

    const roles = f.roles || [];
    if (Array.isArray(roles) && roles.length > 0) {
      where.role = { [Op.in]: roles };
    }

    const deviceTypes = f.device_types || [];
    if (Array.isArray(deviceTypes) && deviceTypes.length > 0) {
      where.device_type = { [Op.in]: deviceTypes };
    }

    if (f.registered_from || f.registered_to) {
      where.created_at = {};
      if (f.registered_from) where.created_at[Op.gte] = new Date(f.registered_from);
      if (f.registered_to) where.created_at[Op.lte] = new Date(f.registered_to);
    }
    if (f.last_active_from || f.last_active_to) {
      where.last_active_at = {};
      if (f.last_active_from) where.last_active_at[Op.gte] = new Date(f.last_active_from);
      if (f.last_active_to) where.last_active_at[Op.lte] = new Date(f.last_active_to);
    }

    const hasFcm = f.has_fcm;
    if (requireFcmForSend || hasFcm === true || hasFcm === 'true') {
      where.fcm_token = { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] };
    } else if (hasFcm === false || hasFcm === 'false') {
      where[Op.or] = [{ fcm_token: null }, { fcm_token: '' }];
    }

    if (f.search) {
      // Search resolved asynchronously in listAudienceUsers / resolveAudience via findAdminSearchUserIds.
    }

    console.log('🟢 [SERVICE] buildUserWhere result:', JSON.stringify(where).substring(0, 200));
    return where;
  }

  async _applySearchFilter(where, filters = {}) {
    const search = filters.search ? String(filters.search).trim() : '';
    if (!search) return where;

    const userIds = await findAdminSearchUserIds(search);
    if (userIds.length === 0) {
      where.id = { [Op.in]: [-1] };
      return where;
    }
    where.id = where.id?.[Op.in]
      ? { [Op.in]: userIds.filter((id) => where.id[Op.in].includes(id)) }
      : { [Op.in]: userIds };
    return where;
  }

  _audienceAttributes() {
    return [
      'id', 'phone', 'email', 'role', 'fcm_token', 'country_code',
      'country_name', 'device_type', 'is_active', 'last_active_at', 'created_at',
    ];
  }

  async buildAudienceWhere({ target_type, filters, group_id, user_ids }, { forSend = false } = {}) {
    const type = target_type || 'filtered';

    if (type === 'users') {
      const ids = parseUserIds(user_ids);
      if (!ids.length) {
        return { where: { id: { [Op.in]: [-1] } }, type };
      }
      const where = {
        id: { [Op.in]: ids },
        is_deleted: false,
      };
      if (forSend) {
        where.fcm_token = { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] };
      }
      return { where, type };
    }

    if (type === 'group') {
      if (!group_id) throw new BadRequestError('group_id is required for group target', 'GROUP_REQUIRED');
      const group = await PushNotificationGroup.findByPk(group_id, {
        include: [{ model: PushNotificationGroupMember, as: 'members', attributes: ['user_id'] }],
      });
      if (!group) throw new NotFoundError('Group not found', 'GROUP_NOT_FOUND');

      const memberIds = (group.members || []).map((m) => m.user_id);
      const groupFilters = parseFilters(group.filters);
      const campaignFilters = parseFilters(filters);
      const merged = {
        ...groupFilters,
        ...campaignFilters,
        has_fcm: forSend ? true : (campaignFilters.has_fcm ?? groupFilters.has_fcm),
      };
      const where = this.buildUserWhere(merged, { requireFcmForSend: forSend });
      await this._applySearchFilter(where, merged);
      if (memberIds.length > 0) {
        where.id = where.id?.[Op.in]
          ? { [Op.in]: memberIds.filter((id) => where.id[Op.in].includes(id)) }
          : { [Op.in]: memberIds };
      }
      return { where, type, group_name: group.name };
    }

    if (type === 'all') {
      const parsed = parseFilters(filters) || {};
      const merged = { ...parsed, has_fcm: forSend ? true : parsed.has_fcm };
      const where = this.buildUserWhere(merged, { requireFcmForSend: forSend });
      await this._applySearchFilter(where, parsed);
      return { where, type };
    }

    const where = this.buildUserWhere(filters, { requireFcmForSend: forSend });
    await this._applySearchFilter(where, filters);
    return { where, type: 'filtered' };
  }

  _normalizeAudienceInput(input = {}) {
    if (input.target_type || input.group_id || input.user_ids || input.filters) {
      return input;
    }
    return {
      target_type: 'filtered',
      filters: {
        countries: input.countries ? String(input.countries).split(',').filter(Boolean) : undefined,
        roles: input.roles ? String(input.roles).split(',').filter(Boolean) : undefined,
        device_types: input.device_types ? String(input.device_types).split(',').filter(Boolean) : undefined,
        has_fcm: input.has_fcm,
        is_active: input.is_active,
        search: input.search,
        registered_from: input.registered_from,
        registered_to: input.registered_to,
        last_active_from: input.last_active_from,
        last_active_to: input.last_active_to,
      },
    };
  }

  async countAudience(body = {}) {
    const params = this._normalizeAudienceInput(body);
    const { where } = await this.buildAudienceWhere(params, { forSend: false });
    const fcmWhere = {
      ...where,
      fcm_token: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] },
    };
    const [total, withFcm] = await Promise.all([
      User.count({ where }),
      User.count({ where: fcmWhere }),
    ]);
    return {
      total_users: total,
      with_fcm_token: withFcm,
      without_fcm_token: Math.max(0, total - withFcm),
    };
  }

  async _aggregateAudienceBreakdown(where) {
    const sequelize = User.sequelize;
    const countExpr = [sequelize.fn('COUNT', sequelize.col('User.id')), 'count'];

    const [byCountryRows, byDeviceRows, byRoleRows] = await Promise.all([
      User.findAll({
        attributes: ['country_code', countExpr],
        where,
        group: ['country_code'],
        order: [[sequelize.literal('count'), 'DESC']],
        limit: 30,
        raw: true,
      }),
      User.findAll({
        attributes: ['device_type', countExpr],
        where,
        group: ['device_type'],
        order: [[sequelize.literal('count'), 'DESC']],
        limit: 10,
        raw: true,
      }),
      User.findAll({
        attributes: ['role', countExpr],
        where,
        group: ['role'],
        raw: true,
      }),
    ]);

    const by_country = {};
    for (const row of byCountryRows) {
      const key = row.country_code || 'UNKNOWN';
      by_country[key] = Number(row.count) || 0;
    }
    const by_device = {};
    for (const row of byDeviceRows) {
      const key = row.device_type || 'unknown';
      by_device[key] = Number(row.count) || 0;
    }
    const by_role = {};
    for (const row of byRoleRows) {
      if (row.role) by_role[row.role] = Number(row.count) || 0;
    }
    return { by_country, by_device, by_role };
  }

  async resolveAudience(params, { forSend = false, limit = null, offset = 0 } = {}) {
    console.log('🟡 [SERVICE] resolveAudience called:', { target_type: params.target_type, forSend, limit, offset });
    try {
      const { where } = await this.buildAudienceWhere(params, { forSend });
      const query = {
        where,
        attributes: this._audienceAttributes(),
        order: [['id', 'ASC']],
      };
      if (limit != null) {
        query.limit = limit;
        query.offset = offset;
      }
      const users = await User.findAll(query);
      console.log('🟢 [SERVICE] resolveAudience found:', users.length, 'users');
      return users;
    } catch (error) {
      console.error('🔴 [SERVICE] resolveAudience error:', error.message);
      throw error;
    }
  }

  async *streamAudienceBatches(params, { batchSize = 2000 } = {}) {
    let offset = 0;
    while (true) {
      const batch = await this.resolveAudience(params, { forSend: false, limit: batchSize, offset });
      if (!batch.length) break;
      yield batch;
      offset += batch.length;
      if (batch.length < batchSize) break;
    }
  }

  async previewAudience(body = {}) {
    console.log('🟡 [SERVICE] previewAudience called');
    try {
      const params = this._normalizeAudienceInput(body);
      const counts = await this.countAudience(params);
      const { where } = await this.buildAudienceWhere(params, { forSend: false });
      const [breakdown, sampleRows] = await Promise.all([
        counts.total_users > 0 ? this._aggregateAudienceBreakdown(where) : { by_country: {}, by_device: {}, by_role: {} },
        counts.total_users > 0
          ? User.findAll({
            where,
            attributes: this._audienceAttributes(),
            include: [{ model: Profile, as: 'profile', attributes: ['name'], required: false }],
            order: [['last_active_at', 'DESC']],
            limit: 20,
          })
          : [],
      ]);

      return {
        ...counts,
        ...breakdown,
        sample: sampleRows.map((u) => ({
          id: u.id,
          phone: u.phone,
          name: u.profile?.name || null,
          role: u.role,
          country_code: u.country_code,
          country_name: u.country_name,
          device_type: u.device_type,
          is_active: u.is_active,
          last_active_at: u.last_active_at,
          has_fcm: Boolean(u.fcm_token),
        })),
      };
    } catch (error) {
      console.error('🔴 [SERVICE] previewAudience error:', error.message);
      throw error;
    }
  }

  // ---------- Filter options / audience list ----------

  async getFilterOptions() {
    console.log('🟡 [SERVICE] getFilterOptions called at:', new Date().toISOString());
    
    try {
      console.log('🟡 [SERVICE] Fetching countries...');
      const [countries, deviceTypes, fcmStats] = await Promise.all([
        User.findAll({
          attributes: [
            [User.sequelize.fn('DISTINCT', User.sequelize.col('country_code')), 'country_code'],
            'country_name',
          ],
          where: { is_deleted: false, country_code: { [Op.ne]: null } },
          raw: true,
          limit: 500,
        }),
        User.findAll({
          attributes: [[User.sequelize.fn('DISTINCT', User.sequelize.col('device_type')), 'device_type']],
          where: { is_deleted: false, device_type: { [Op.ne]: null } },
          raw: true,
        }),
        Promise.all([
          User.count({ where: { is_deleted: false, fcm_token: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] } } }),
          User.count({ where: { is_deleted: false } }),
          User.count({ where: { is_deleted: false, role: 'client' } }),
          User.count({ where: { is_deleted: false, role: 'kopartner' } }),
        ]),
      ]);

      console.log('🟢 [SERVICE] Countries fetched:', countries.length);
      console.log('🟢 [SERVICE] Device types:', deviceTypes.length);
      console.log('🟢 [SERVICE] FCM Stats:', fcmStats);

      const countryMap = {};
      for (const row of countries) {
        if (!row.country_code) continue;
        countryMap[row.country_code] = row.country_name || row.country_code;
      }

      const result = {
        countries: Object.entries(countryMap).map(([code, name]) => ({ code, name })),
        roles: [
          { value: 'client', label: 'Client', count: fcmStats[2] },
          { value: 'kopartner', label: 'KoPartner', count: fcmStats[3] },
        ],
        device_types: deviceTypes.map((d) => d.device_type).filter(Boolean),
        fcm: {
          with_token: fcmStats[0],
          total_users: fcmStats[1],
          without_token: fcmStats[1] - fcmStats[0],
        },
        ...(() => {
          const s = getFcmStatus();
          return { fcm_ready: s.ready, fcm_error: s.error };
        })(),
      };

      console.log('🟢 [SERVICE] getFilterOptions completed');
      return result;
    } catch (error) {
      console.error('🔴 [SERVICE] getFilterOptions error:', error.message);
      console.error('🔴 [SERVICE] getFilterOptions stack:', error.stack);
      
      // Return fallback data on error
      return {
        countries: [
          { code: 'IN', name: 'India' },
          { code: 'US', name: 'United States' },
          { code: 'GB', name: 'United Kingdom' }
        ],
        roles: [
          { value: 'client', label: 'Client', count: 0 },
          { value: 'kopartner', label: 'KoPartner', count: 0 }
        ],
        device_types: ['android', 'ios'],
        fcm: {
          with_token: 0,
          total_users: 0,
          without_token: 0
        },
        fcm_ready: true,
        fcm_error: null
      };
    }
  }

  async listAudienceUsers(query = {}) {
    console.log('🟡 [SERVICE] listAudienceUsers called at:', new Date().toISOString());
    console.log('🟡 [SERVICE] Query:', query);
    
    try {
      const { page, pageSize, offset, limit } = getPagination(query, 20);
      const filters = {
        countries: query.countries ? String(query.countries).split(',').filter(Boolean) : undefined,
        roles: query.roles ? String(query.roles).split(',').filter(Boolean) : undefined,
        device_types: query.device_types ? String(query.device_types).split(',').filter(Boolean) : undefined,
        has_fcm: query.has_fcm,
        is_active: query.is_active,
        search: query.search,
        registered_from: query.registered_from,
        registered_to: query.registered_to,
        last_active_from: query.last_active_from,
        last_active_to: query.last_active_to,
      };
      if (filters.search) {
        const searchIds = await findAdminSearchUserIds(String(filters.search).trim());
        if (searchIds.length === 0) {
          return {
            users: [],
            pagination: {
              page,
              page_size: pageSize,
              total: 0,
              total_pages: 0,
            },
          };
        }
      }
      const where = this.buildUserWhere(filters);
      await this._applySearchFilter(where, filters);

      const [rows, count] = await Promise.all([
        User.findAll({
          where,
          include: [{ model: Profile, as: 'profile', attributes: ['name', 'city'], required: false }],
          attributes: [
            'id', 'phone', 'email', 'role', 'fcm_token', 'country_code', 'country_name',
            'device_type', 'device_name', 'is_active', 'last_active_at', 'app_version', 'created_at',
          ],
          order: [['last_active_at', 'DESC'], ['created_at', 'DESC']],
          offset,
          limit,
        }),
        User.count({ where }),
      ]);

      console.log('🟢 [SERVICE] listAudienceUsers found:', count, 'users');

      return {
        users: rows.map((u) => {
          const j = u.toJSON();
          return {
            ...j,
            has_fcm: Boolean(j.fcm_token),
            fcm_token_preview: j.fcm_token ? `${j.fcm_token.slice(0, 24)}...` : null,
            fcm_token: undefined,
          };
        }),
        pagination: {
          page,
          page_size: pageSize,
          total: count,
          total_pages: Math.ceil(count / pageSize) || 1,
        },
      };
    } catch (error) {
      console.error('🔴 [SERVICE] listAudienceUsers error:', error.message);
      console.error('🔴 [SERVICE] listAudienceUsers stack:', error.stack);
      throw error;
    }
  }

  // ---------- Groups CRUD ----------

  async listGroups() {
    console.log('🟡 [SERVICE] listGroups called at:', new Date().toISOString());
    
    try {
      const groups = await PushNotificationGroup.findAll({
        order: [['created_at', 'DESC']],
        include: [{
          model: PushNotificationGroupMember,
          as: 'members',
          attributes: ['id'],
        }],
      });
      
      console.log('🟢 [SERVICE] listGroups found:', groups.length, 'groups');
      
      return groups.map((g) => {
        const j = g.toJSON();
        return {
          ...j,
          member_count: (j.members || []).length,
          members: undefined,
        };
      });
    } catch (error) {
      console.error('🔴 [SERVICE] listGroups error:', error.message);
      console.error('🔴 [SERVICE] listGroups stack:', error.stack);
      throw error;
    }
  }

  async getGroup(id) {
    console.log('🟡 [SERVICE] getGroup called for ID:', id);
    
    try {
      const group = await PushNotificationGroup.findByPk(id, {
        include: [{
          model: PushNotificationGroupMember,
          as: 'members',
          include: [{
            model: User,
            as: 'user',
            attributes: ['id', 'phone', 'email', 'role', 'country_code', 'fcm_token', 'is_active'],
            include: [{ model: Profile, as: 'profile', attributes: ['name'], required: false }],
          }],
        }],
      });
      
      if (!group) throw new NotFoundError('Group not found', 'GROUP_NOT_FOUND');
      
      const j = group.toJSON();
      j.members = (j.members || []).map((m) => ({
        id: m.id,
        user_id: m.user_id,
        created_at: m.created_at,
        user: m.user
          ? {
              ...m.user,
              has_fcm: Boolean(m.user.fcm_token),
              fcm_token: undefined,
            }
          : null,
      }));
      
      console.log('🟢 [SERVICE] getGroup found group:', j.name);
      return j;
    } catch (error) {
      console.error('🔴 [SERVICE] getGroup error:', error.message);
      console.error('🔴 [SERVICE] getGroup stack:', error.stack);
      throw error;
    }
  }

  async createGroup(data, adminId) {
    console.log('🟡 [SERVICE] createGroup called at:', new Date().toISOString());
    console.log('🟡 [SERVICE] Data:', data);
    
    try {
      if (!data.name || !String(data.name).trim()) {
        throw new BadRequestError('Group name is required', 'NAME_REQUIRED');
      }
      
      const group = await PushNotificationGroup.create({
        name: String(data.name).trim(),
        description: data.description || null,
        filters: parseFilters(data.filters),
        created_by: adminId || null,
        updated_at: new Date(),
      });

      const memberIds = parseUserIds(data.user_ids || data.members);
      if (memberIds.length) {
        await PushNotificationGroupMember.bulkCreate(
          memberIds.map((user_id) => ({ group_id: group.id, user_id })),
          { ignoreDuplicates: true }
        );
      }
      
      console.log('🟢 [SERVICE] createGroup created:', group.name);
      return this.getGroup(group.id);
    } catch (error) {
      console.error('🔴 [SERVICE] createGroup error:', error.message);
      console.error('🔴 [SERVICE] createGroup stack:', error.stack);
      throw error;
    }
  }

  async updateGroup(id, data) {
    console.log('🟡 [SERVICE] updateGroup called for ID:', id);
    
    try {
      const group = await PushNotificationGroup.findByPk(id);
      if (!group) throw new NotFoundError('Group not found', 'GROUP_NOT_FOUND');

      const updates = { updated_at: new Date() };
      if (data.name !== undefined) updates.name = String(data.name).trim();
      if (data.description !== undefined) updates.description = data.description;
      if (data.filters !== undefined) updates.filters = parseFilters(data.filters);
      await group.update(updates);

      if (data.user_ids !== undefined || data.members !== undefined) {
        const memberIds = parseUserIds(data.user_ids || data.members);
        await PushNotificationGroupMember.destroy({ where: { group_id: id } });
        if (memberIds.length) {
          await PushNotificationGroupMember.bulkCreate(
            memberIds.map((user_id) => ({ group_id: id, user_id }))
          );
        }
      }
      
      console.log('🟢 [SERVICE] updateGroup updated:', group.name);
      return this.getGroup(id);
    } catch (error) {
      console.error('🔴 [SERVICE] updateGroup error:', error.message);
      console.error('🔴 [SERVICE] updateGroup stack:', error.stack);
      throw error;
    }
  }

  async deleteGroup(id) {
    console.log('🟡 [SERVICE] deleteGroup called for ID:', id);
    
    try {
      const group = await PushNotificationGroup.findByPk(id);
      if (!group) throw new NotFoundError('Group not found', 'GROUP_NOT_FOUND');
      await group.destroy();
      
      console.log('🟢 [SERVICE] deleteGroup deleted:', id);
      return { deleted: true };
    } catch (error) {
      console.error('🔴 [SERVICE] deleteGroup error:', error.message);
      console.error('🔴 [SERVICE] deleteGroup stack:', error.stack);
      throw error;
    }
  }

  async addGroupMembers(groupId, userIds) {
    console.log('🟡 [SERVICE] addGroupMembers called for group:', groupId);
    
    try {
      const group = await PushNotificationGroup.findByPk(groupId);
      if (!group) throw new NotFoundError('Group not found', 'GROUP_NOT_FOUND');
      const ids = parseUserIds(userIds);
      if (!ids.length) throw new BadRequestError('user_ids required', 'USER_IDS_REQUIRED');
      await PushNotificationGroupMember.bulkCreate(
        ids.map((user_id) => ({ group_id: groupId, user_id })),
        { ignoreDuplicates: true }
      );
      
      console.log('🟢 [SERVICE] addGroupMembers added:', ids.length, 'members');
      return this.getGroup(groupId);
    } catch (error) {
      console.error('🔴 [SERVICE] addGroupMembers error:', error.message);
      console.error('🔴 [SERVICE] addGroupMembers stack:', error.stack);
      throw error;
    }
  }

  async removeGroupMember(groupId, userId) {
    console.log('🟡 [SERVICE] removeGroupMember called for group:', groupId, 'user:', userId);
    
    try {
      await PushNotificationGroupMember.destroy({ where: { group_id: groupId, user_id: userId } });
      console.log('🟢 [SERVICE] removeGroupMember removed');
      return this.getGroup(groupId);
    } catch (error) {
      console.error('🔴 [SERVICE] removeGroupMember error:', error.message);
      console.error('🔴 [SERVICE] removeGroupMember stack:', error.stack);
      throw error;
    }
  }

  // ---------- Campaigns CRUD ----------

  async getStats() {
    console.log('🟡 [SERVICE] getStats called at:', new Date().toISOString());
    
    try {
      console.log('🟡 [SERVICE] Counting campaigns...');
      const [total, draft, sent, failed, scheduled, withFcm] = await Promise.all([
        PushNotification.count(),
        PushNotification.count({ where: { status: 'draft' } }),
        PushNotification.count({ where: { status: { [Op.in]: ['sent', 'partial'] } } }),
        PushNotification.count({ where: { status: 'failed' } }),
        PushNotification.count({ where: { status: 'scheduled' } }),
        User.count({
          where: {
            is_deleted: false,
            fcm_token: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] },
          },
        }),
      ]);
      
      console.log('🟢 [SERVICE] Campaign counts:', { total, draft, sent, failed, scheduled });
      console.log('🟢 [SERVICE] Users with FCM:', withFcm);
      
      const fcm = getFcmStatus();
      console.log('🟢 [SERVICE] FCM Status:', fcm);
      
      const result = {
        total_campaigns: total,
        draft,
        sent,
        failed,
        scheduled,
        users_with_fcm: withFcm,
        fcm_ready: fcm.ready,
        fcm_error: fcm.error,
      };
      
      console.log('🟢 [SERVICE] getStats completed');
      return result;
    } catch (error) {
      console.error('🔴 [SERVICE] getStats error:', error.message);
      console.error('🔴 [SERVICE] getStats stack:', error.stack);
      
      // Return fallback data on error
      return {
        total_campaigns: 0,
        draft: 0,
        sent: 0,
        failed: 0,
        scheduled: 0,
        users_with_fcm: 0,
        fcm_ready: true,
        fcm_error: null
      };
    }
  }

  async listCampaigns(query = {}) {
    console.log('🟡 [SERVICE] listCampaigns called at:', new Date().toISOString());
    console.log('🟡 [SERVICE] Query:', query);
    
    try {
      const { page, pageSize, offset, limit } = getPagination(query, 20);
      const where = {};
      if (query.status) where.status = query.status;
      if (query.search) {
        where[Op.or] = [
          { title: { [Op.like]: `%${query.search}%` } },
          { body: { [Op.like]: `%${query.search}%` } },
        ];
      }

      const { rows, count } = await PushNotification.findAndCountAll({
        where,
        include: [{ model: PushNotificationGroup, as: 'group', attributes: ['id', 'name'], required: false }],
        order: [['created_at', 'DESC']],
        offset,
        limit,
      });

      console.log('🟢 [SERVICE] listCampaigns found:', count, 'campaigns');

      return {
        campaigns: rows,
        pagination: {
          page,
          page_size: pageSize,
          total: count,
          total_pages: Math.ceil(count / pageSize) || 1,
        },
      };
    } catch (error) {
      console.error('🔴 [SERVICE] listCampaigns error:', error.message);
      console.error('🔴 [SERVICE] listCampaigns stack:', error.stack);
      throw error;
    }
  }

  async getCampaign(id) {
    console.log('🟡 [SERVICE] getCampaign called for ID:', id);
    
    try {
      const campaign = await PushNotification.findByPk(id, {
        include: [{ model: PushNotificationGroup, as: 'group', attributes: ['id', 'name'], required: false }],
      });
      if (!campaign) throw new NotFoundError('Campaign not found', 'CAMPAIGN_NOT_FOUND');
      
      console.log('🟢 [SERVICE] getCampaign found:', campaign.title);
      return campaign;
    } catch (error) {
      console.error('🔴 [SERVICE] getCampaign error:', error.message);
      console.error('🔴 [SERVICE] getCampaign stack:', error.stack);
      throw error;
    }
  }

  validateCampaignPayload(data, { partial = false } = {}) {
    if (!partial || data.title !== undefined) {
      if (!data.title || !String(data.title).trim()) {
        throw new BadRequestError('title is required', 'TITLE_REQUIRED');
      }
    }
    if (!partial || data.body !== undefined) {
      if (!data.body || !String(data.body).trim()) {
        throw new BadRequestError('body is required', 'BODY_REQUIRED');
      }
    }
  }

  async createCampaign(data, adminId) {
    console.log('🟡 [SERVICE] createCampaign called at:', new Date().toISOString());
    
    try {
      this.validateCampaignPayload(data);
      const campaign = await PushNotification.create({
        title: String(data.title).trim(),
        body: String(data.body).trim(),
        image_url: data.image_url || null,
        deep_link: data.deep_link || null,
        data_payload: data.data_payload || null,
        target_type: data.target_type || 'filtered',
        filters: parseFilters(data.filters),
        group_id: data.group_id || null,
        user_ids: parseUserIds(data.user_ids),
        status: data.scheduled_at ? 'scheduled' : 'draft',
        scheduled_at: data.scheduled_at || null,
        created_by: adminId || null,
        updated_at: new Date(),
      });
      
      console.log('🟢 [SERVICE] createCampaign created:', campaign.id);
      return this.getCampaign(campaign.id);
    } catch (error) {
      console.error('🔴 [SERVICE] createCampaign error:', error.message);
      console.error('🔴 [SERVICE] createCampaign stack:', error.stack);
      throw error;
    }
  }

  async updateCampaign(id, data) {
    console.log('🟡 [SERVICE] updateCampaign called for ID:', id);
    
    try {
      const campaign = await PushNotification.findByPk(id);
      if (!campaign) throw new NotFoundError('Campaign not found', 'CAMPAIGN_NOT_FOUND');
      if (['sending', 'sent', 'partial'].includes(campaign.status) && data.force !== true) {
        throw new BadRequestError('Cannot edit a sent/sending campaign', 'CAMPAIGN_LOCKED');
      }

      this.validateCampaignPayload({ ...campaign.toJSON(), ...data }, { partial: true });

      const updates = { updated_at: new Date() };
      const fields = [
        'title', 'body', 'image_url', 'deep_link', 'data_payload',
        'target_type', 'group_id', 'scheduled_at',
      ];
      for (const f of fields) {
        if (data[f] !== undefined) updates[f] = data[f];
      }
      if (data.filters !== undefined) updates.filters = parseFilters(data.filters);
      if (data.user_ids !== undefined) updates.user_ids = parseUserIds(data.user_ids);
      if (data.scheduled_at) updates.status = 'scheduled';
      if (data.status === 'draft') updates.status = 'draft';

      await campaign.update(updates);
      
      console.log('🟢 [SERVICE] updateCampaign updated:', campaign.id);
      return this.getCampaign(id);
    } catch (error) {
      console.error('🔴 [SERVICE] updateCampaign error:', error.message);
      console.error('🔴 [SERVICE] updateCampaign stack:', error.stack);
      throw error;
    }
  }

  async deleteCampaign(id) {
    console.log('🟡 [SERVICE] deleteCampaign called for ID:', id);
    
    try {
      const campaign = await PushNotification.findByPk(id);
      if (!campaign) throw new NotFoundError('Campaign not found', 'CAMPAIGN_NOT_FOUND');
      if (campaign.status === 'sending') {
        throw new BadRequestError('Cannot delete while sending', 'CAMPAIGN_SENDING');
      }
      await PushNotificationHistory.destroy({ where: { push_notification_id: id } });
      await campaign.destroy();
      
      console.log('🟢 [SERVICE] deleteCampaign deleted');
      return { deleted: true };
    } catch (error) {
      console.error('🔴 [SERVICE] deleteCampaign error:', error.message);
      console.error('🔴 [SERVICE] deleteCampaign stack:', error.stack);
      throw error;
    }
  }

  async getCampaignHistory(id, query = {}) {
    console.log('🟡 [SERVICE] getCampaignHistory called for ID:', id);
    
    try {
      await this.getCampaign(id);
      const { page, pageSize, offset, limit } = getPagination(query, 50);
      const where = { push_notification_id: id };
      if (query.status) where.status = query.status;
      if (query.country_code) where.country_code = query.country_code;

      const { rows, count } = await PushNotificationHistory.findAndCountAll({
        where,
        include: [{
          model: User,
          as: 'user',
          attributes: ['id', 'phone', 'email', 'role'],
          include: [{ model: Profile, as: 'profile', attributes: ['name'], required: false }],
        }],
        order: [['created_at', 'DESC']],
        offset,
        limit,
      });

      console.log('🟢 [SERVICE] getCampaignHistory found:', count, 'records');

      return {
        history: rows,
        pagination: {
          page,
          page_size: pageSize,
          total: count,
          total_pages: Math.ceil(count / pageSize) || 1,
        },
      };
    } catch (error) {
      console.error('🔴 [SERVICE] getCampaignHistory error:', error.message);
      console.error('🔴 [SERVICE] getCampaignHistory stack:', error.stack);
      throw error;
    }
  }

  /**
   * Send campaign via FCM + write delivery history + in-app notifications
   */
  async sendCampaign(id) {
    console.log('🟡 [SERVICE] sendCampaign called for ID:', id);
    
    try {
      const campaign = await PushNotification.findByPk(id);
      if (!campaign) throw new NotFoundError('Campaign not found', 'CAMPAIGN_NOT_FOUND');
      if (campaign.status === 'sending') {
        throw new BadRequestError('Campaign is already sending', 'ALREADY_SENDING');
      }
      if (!isFcmConfigured()) {
        const { error } = getFcmStatus();
        throw new BadRequestError(
          error || 'Firebase is not configured. Add Admin service account JSON and restart server.',
          'FCM_NOT_CONFIGURED'
        );
      }

      await campaign.update({ status: 'sending', updated_at: new Date() });

      try {
        const audienceParams = {
          target_type: campaign.target_type,
          filters: campaign.filters,
          group_id: campaign.group_id,
          user_ids: campaign.user_ids,
        };

        const counts = await this.countAudience(audienceParams);
        await PushNotificationHistory.destroy({ where: { push_notification_id: id } });

        let successCount = 0;
        let failureCount = 0;
        let skipCount = 0;
        let totalTargets = 0;

        for await (const batch of this.streamAudienceBatches(audienceParams, { batchSize: 2000 })) {
          totalTargets += batch.length;
          const historyRows = [];
          const tokens = [];
          const tokenToUser = new Map();

          for (const u of batch) {
            if (!u.fcm_token) {
              skipCount += 1;
              historyRows.push({
                push_notification_id: id,
                user_id: u.id,
                fcm_token: null,
                status: 'skipped',
                error_message: 'No FCM token',
                country_code: u.country_code,
                country_name: u.country_name,
                device_type: u.device_type,
                sent_at: null,
              });
              continue;
            }
            tokens.push(u.fcm_token);
            tokenToUser.set(u.fcm_token, u);
            historyRows.push({
              push_notification_id: id,
              user_id: u.id,
              fcm_token: u.fcm_token,
              status: 'pending',
              country_code: u.country_code,
              country_name: u.country_name,
              device_type: u.device_type,
            });
          }

          if (historyRows.length) {
            await PushNotificationHistory.bulkCreate(historyRows);
          }

          if (tokens.length > 0) {
            const result = await sendMulticast({
              tokens,
              title: campaign.title,
              body: campaign.body,
              imageUrl: campaign.image_url,
              deepLink: campaign.deep_link,
              dataPayload: {
                ...(campaign.data_payload || {}),
                campaign_id: campaign.id,
                type: 'push_campaign',
              },
            });

            successCount += result.successCount;
            failureCount += result.failureCount;

            for (const r of result.results) {
              const u = tokenToUser.get(r.token);
              if (!u) continue;
              await PushNotificationHistory.update(
                {
                  status: r.success ? 'sent' : 'failed',
                  fcm_message_id: r.messageId || null,
                  error_message: r.error || null,
                  sent_at: r.success ? new Date() : null,
                },
                { where: { push_notification_id: id, user_id: u.id } }
              );

              if (r.success) {
                await Notification.create({
                  user_id: u.id,
                  type: 'system',
                  title: campaign.title,
                  body: campaign.body,
                  link: campaign.deep_link,
                  extra_data: {
                    source: 'push_campaign',
                    campaign_id: campaign.id,
                    image_url: campaign.image_url,
                  },
                }).catch(() => {});
              } else if (
                r.errorCode === 'messaging/registration-token-not-registered' ||
                r.errorCode === 'messaging/invalid-registration-token'
              ) {
                await User.update({ fcm_token: null }, { where: { id: u.id } }).catch(() => {});
              }
            }
          }
        }

        let status = 'sent';
        const tokensAttempted = successCount + failureCount;
        if (successCount === 0 && tokensAttempted > 0) status = 'failed';
        else if (failureCount > 0 && successCount > 0) status = 'partial';
        else if (tokensAttempted === 0 && counts.with_fcm_token === 0) status = 'failed';

        await campaign.update({
          status,
          sent_at: new Date(),
          total_targets: totalTargets || counts.total_users,
          success_count: successCount,
          failure_count: failureCount,
          skip_count: skipCount,
          updated_at: new Date(),
        });

        console.log('🟢 [SERVICE] sendCampaign completed:', { status, successCount, failureCount, totalTargets });
        return this.getCampaign(id);
      } catch (err) {
        await campaign.update({ status: 'failed', updated_at: new Date() });
        throw err;
      }
    } catch (error) {
      console.error('🔴 [SERVICE] sendCampaign error:', error.message);
      console.error('🔴 [SERVICE] sendCampaign stack:', error.stack);
      throw error;
    }
  }

  async previewGroupAudience(groupId, extraFilters = {}) {
    const group = await PushNotificationGroup.findByPk(groupId);
    if (!group) throw new NotFoundError('Group not found', 'GROUP_NOT_FOUND');
    return this.previewAudience({
      target_type: 'group',
      group_id: groupId,
      filters: extraFilters,
    });
  }
}

console.log('🟣 [SERVICE] adminPushNotificationService loaded successfully');
module.exports = new AdminPushNotificationService();