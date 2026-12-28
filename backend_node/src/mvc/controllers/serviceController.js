const { ServiceCatalog } = require('../../models');
const { success } = require('../utils/responses');
const { formatDurationLabel } = require('../utils/serviceDuration');

const SERVICE_CACHE_MS = 10 * 60 * 1000;
const DB_LOAD_TIMEOUT_MS = 8000;
let servicesCache = { data: null, expiresAt: 0, refreshing: false };
let homeServicesCache = { data: null, expiresAt: 0, refreshing: false };

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`${label} timeout after ${ms}ms`)), ms);
    }),
  ]);
}

const SERVICE_ATTRIBUTES = [
  'id',
  'key',
  'name',
  'display_name',
  'icon',
  'description',
  'default_rate',
  'offer_price',
  'duration_minutes',
  'is_active',
  'is_home_active',
  'is_listing_active',
  'display_order',
];

function formatServiceRow(service, { iconFallback = null } = {}) {
  const durationMinutes = Number(service.duration_minutes) || 60;
  const row = {
    id: service.id,
    key: service.key,
    name: service.name,
    display_name: service.display_name || service.name,
    icon: service.icon || iconFallback,
    description: service.description || 'Professional support service',
    default_rate: service.default_rate,
    offer_price: service.offer_price,
    duration_minutes: durationMinutes,
    duration_label: formatDurationLabel(durationMinutes),
    is_active: service.is_active,
    is_home_active: service.is_home_active,
    is_listing_active: service.is_listing_active,
    display_order: service.display_order,
  };
  row.display_price = row.offer_price && row.offer_price > 0
    ? row.offer_price
    : row.default_rate;
  return row;
}

async function loadAllServicesFromDb() {
  const services = await ServiceCatalog.findAll({
    where: { is_active: true },
    order: [['display_order', 'ASC']],
    attributes: SERVICE_ATTRIBUTES,
  });

  const formattedServices = services.map((s) => formatServiceRow(s));
  return {
    success: true,
    services: formattedServices || [],
    total: formattedServices.length,
    timestamp: new Date().toISOString(),
  };
}

async function loadHomeServicesFromDb() {
  const services = await ServiceCatalog.findAll({
    where: {
      is_active: true,
      is_home_active: true,
    },
    order: [['display_order', 'ASC']],
    attributes: SERVICE_ATTRIBUTES,
  });

  const formattedServices = services.map((s) => formatServiceRow(s, { iconFallback: '📌' }));
  return {
    success: true,
    services: formattedServices || [],
    total: formattedServices.length,
    timestamp: new Date().toISOString(),
  };
}

function scheduleCacheRefresh(cacheRef, loader, logLabel) {
  if (cacheRef.refreshing) return;
  cacheRef.refreshing = true;
  withTimeout(loader(), DB_LOAD_TIMEOUT_MS, logLabel)
    .then((payload) => {
      cacheRef.data = payload;
      cacheRef.expiresAt = Date.now() + SERVICE_CACHE_MS;
    })
    .catch((err) => {
      console.warn(`[services-cache] ${logLabel} refresh failed:`, err.message);
    })
    .finally(() => {
      cacheRef.refreshing = false;
    });
}

class ServiceController {
  /**
   * Get all services from database
   * GET /api/v1/services
   */
  async getServices(req, res, next) {
    try {
      if (servicesCache.data) {
        if (Date.now() >= servicesCache.expiresAt) {
          scheduleCacheRefresh(servicesCache, loadAllServicesFromDb, 'all-services');
        }
        return res.json(servicesCache.data);
      }

      const payload = await withTimeout(loadAllServicesFromDb(), DB_LOAD_TIMEOUT_MS, 'all-services');
      console.log(`✅ Found ${payload.services.length} services from database`);
      servicesCache = { data: payload, expiresAt: Date.now() + SERVICE_CACHE_MS, refreshing: false };
      return res.json(payload);
    } catch (error) {
      if (servicesCache.data) return res.json(servicesCache.data);
      console.error('❌ Error fetching services:', error);
      next(error);
    }
  }

  /**
   * Get single service by key
   * GET /api/v1/services/:key
   */
  async getServiceByKey(req, res, next) {
    try {
      const service = await ServiceCatalog.findOne({
        where: { 
          key: req.params.key,
          is_active: true 
        },
        attributes: SERVICE_ATTRIBUTES,
      });
      
      if (!service) {
        return res.status(404).json({
          success: false,
          message: 'Service not found'
        });
      }
      
      const formattedService = formatServiceRow(service);
      
      return res.json({
        success: true,
        service: formattedService,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get services for home page only
   * GET /api/v1/services/home
   */
  async getHomeServices(req, res, next) {
    try {
      if (homeServicesCache.data) {
        if (Date.now() >= homeServicesCache.expiresAt) {
          scheduleCacheRefresh(homeServicesCache, loadHomeServicesFromDb, 'home-services');
        }
        return res.json(homeServicesCache.data);
      }

      const payload = await withTimeout(loadHomeServicesFromDb(), DB_LOAD_TIMEOUT_MS, 'home-services');
      console.log(`✅ [Home] Found ${payload.services.length} services for home page`);
      homeServicesCache = { data: payload, expiresAt: Date.now() + SERVICE_CACHE_MS, refreshing: false };
      return res.json(payload);
    } catch (error) {
      if (homeServicesCache.data) return res.json(homeServicesCache.data);
      console.error('❌ Error fetching home services:', error);
      next(error);
    }
  }

  async warmHomeServicesCache() {
    const payload = await loadHomeServicesFromDb();
    homeServicesCache = { data: payload, expiresAt: Date.now() + SERVICE_CACHE_MS, refreshing: false };
    console.log(`✅ [warmup] Home services cache ready (${payload.services.length})`);
    return payload;
  }
}

module.exports = new ServiceController();