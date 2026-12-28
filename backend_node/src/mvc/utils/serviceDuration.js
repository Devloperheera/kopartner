/**
 * Service session length + rebook reminder helpers.
 * duration_minutes is stored on service_catalog and stamped onto booking.selected_services.
 */

const { ServiceCatalog } = require('../../models');

const DURATION_OPTIONS = [
  { minutes: 30, label: 'Half hour' },
  ...Array.from({ length: 47 }, (_, i) => {
    const h = 1 + i * 0.5;
    return { minutes: Math.round(h * 60), label: `${h} hour${h === 1 ? '' : 's'}` };
  }),
  { minutes: 2880, label: '2 days' },
  { minutes: 4320, label: '3 days' },
  { minutes: 10080, label: '1 week' },
  { minutes: 20160, label: '2 weeks' },
  { minutes: 43200, label: '1 month' },
];

const DEFAULTS = {
  duration_minutes: 60,
  rebook_discount_percent: 10,
  rebook_reminder_minutes_before: 10,
  rebook_reminder_interval_minutes: 1,
};

function formatDurationLabel(minutes) {
  const n = Number(minutes) || DEFAULTS.duration_minutes;
  const found = DURATION_OPTIONS.find((o) => o.minutes === n);
  if (found) return found.label;
  if (n < 60) return `${n} min`;
  if (n < 1440) {
    const h = n / 60;
    return Number.isInteger(h) ? `${h} hour${h === 1 ? '' : 's'}` : `${h} hours`;
  }
  const d = n / 1440;
  if (Number.isInteger(d) && d < 30) return `${d} day${d === 1 ? '' : 's'}`;
  return `${Math.round(d)} days`;
}

function parseServices(booking) {
  const raw = booking?.selected_services;
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function sessionFromStampedServices(services) {
  if (!services.length) return { ...DEFAULTS };
  let best = services[0];
  for (const s of services) {
    const a = Number(s.duration_minutes) || Number(s.duration) * 60 || 0;
    const b = Number(best.duration_minutes) || Number(best.duration) * 60 || 0;
    if (a > b) best = s;
  }
  const duration_minutes =
    Number(best.duration_minutes) ||
    (Number(best.duration) ? Math.round(Number(best.duration) * 60) : DEFAULTS.duration_minutes);
  return {
    duration_minutes: duration_minutes || DEFAULTS.duration_minutes,
    rebook_discount_percent:
      Number(best.rebook_discount_percent) || DEFAULTS.rebook_discount_percent,
    rebook_reminder_minutes_before:
      Number(best.rebook_reminder_minutes_before) || DEFAULTS.rebook_reminder_minutes_before,
    rebook_reminder_interval_minutes:
      Number(best.rebook_reminder_interval_minutes) || DEFAULTS.rebook_reminder_interval_minutes,
  };
}

async function stampSelectedServices(selected) {
  const list = Array.isArray(selected) ? selected : [];
  const keys = [...new Set(list.map((s) => s.service_key || s.key).filter(Boolean))];
  let map = {};
  if (keys.length) {
    const rows = await ServiceCatalog.findAll({ where: { key: keys } });
    map = Object.fromEntries(rows.map((r) => [r.key, r.toJSON ? r.toJSON() : r]));
  }

  return list.map((s) => {
    const key = s.service_key || s.key;
    const cat = map[key] || {};
    const duration_minutes =
      Number(cat.duration_minutes) ||
      Number(s.duration_minutes) ||
      (Number(s.duration) ? Math.round(Number(s.duration) * 60) : DEFAULTS.duration_minutes);
    return {
      service_key: key,
      name: s.name || cat.display_name || cat.name || key,
      rate: s.rate || s.price || s.amount || cat.default_rate || 0,
      duration: duration_minutes / 60,
      duration_minutes,
      rebook_discount_percent:
        Number(cat.rebook_discount_percent) || DEFAULTS.rebook_discount_percent,
      rebook_reminder_minutes_before:
        Number(cat.rebook_reminder_minutes_before) || DEFAULTS.rebook_reminder_minutes_before,
      rebook_reminder_interval_minutes:
        Number(cat.rebook_reminder_interval_minutes) || DEFAULTS.rebook_reminder_interval_minutes,
    };
  });
}

async function resolveBookingSession(booking) {
  const services = parseServices(booking);
  const stamped = sessionFromStampedServices(services);
  const hasStamp = services.some((s) => s.duration_minutes || s.rebook_discount_percent);
  if (hasStamp) return stamped;

  const keys = services.map((s) => s.service_key || s.key).filter(Boolean);
  if (!keys.length) return { ...DEFAULTS };

  const rows = await ServiceCatalog.findAll({ where: { key: keys } });
  if (!rows.length) return { ...DEFAULTS };
  const fake = rows.map((r) => ({
    duration_minutes: r.duration_minutes,
    rebook_discount_percent: r.rebook_discount_percent,
    rebook_reminder_minutes_before: r.rebook_reminder_minutes_before,
    rebook_reminder_interval_minutes: r.rebook_reminder_interval_minutes,
  }));
  return sessionFromStampedServices(fake);
}

module.exports = {
  DURATION_OPTIONS,
  DEFAULTS,
  formatDurationLabel,
  stampSelectedServices,
  resolveBookingSession,
};
