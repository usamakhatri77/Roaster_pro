/**
 * Location maths for geofencing. Pure functions — no I/O.
 */
const EARTH_RADIUS_M = 6_371_000;
const rad = (deg) => (deg * Math.PI) / 180;

/** Great-circle distance in metres between two `{ lat, lng }` points (haversine). */
export function distanceMetres(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

/** "::ffff:10.0.0.7" → "10.0.0.7" */
const normalizeIp = (ip = '') => ip.replace(/^::ffff:/, '');

const ipv4ToInt = (ip) => {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) return null;
  return parts.reduce((acc, p) => (acc << 8) + p, 0) >>> 0;
};

/**
 * True when `ip` matches one of `rules`: exact addresses ("203.0.113.7", "::1") or IPv4
 * CIDR ranges ("203.0.113.0/24").
 */
export function ipMatches(ip, rules = []) {
  const addr = normalizeIp(ip);
  if (!addr) return false;
  return rules.some((rule) => {
    const [base, bits] = rule.trim().split('/');
    if (bits === undefined) return normalizeIp(base) === addr;
    const a = ipv4ToInt(addr);
    const b = ipv4ToInt(base);
    const n = Number(bits);
    if (a === null || b === null || !(n >= 0 && n <= 32)) return false;
    const mask = n === 0 ? 0 : (~0 << (32 - n)) >>> 0;
    return (a & mask) === (b & mask);
  });
}

/** "1.4 km" / "320 m" */
export const formatDistance = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
