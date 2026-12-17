export const SUPER_ADMIN_SECTIONS = [
  'overview',
  'gyms',
  'inquiries',
  'invitations',
  'subscriptions',
  'staff',
  'support',
  'reviews',
  'reports',
  'notifications',
  'settings',
  'profile',
];

const SUPER_ADMIN_SECTION_SET = new Set(SUPER_ADMIN_SECTIONS);
const GYM_STAFF_OR_MEMBER_ROLES = new Set(['trainer', 'receptionist', 'member']);

export function getDefaultRouteForRole(role) {
  if (role === 'super_admin') return '/super-admin/dashboard';
  if (role === 'gym_owner') return '/owner/dashboard';
  if (GYM_STAFF_OR_MEMBER_ROLES.has(role)) return '/account';
  return '/';
}

export function sanitizeNextPath(nextParam) {
  if (typeof nextParam !== 'string') return null;
  const trimmed = nextParam.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return null;
  }
  if (trimmed === '/login' || trimmed.startsWith('/login?')) {
    return null;
  }
  return trimmed;
}

export function isSuperAdminPath(pathname) {
  return pathname === '/super-admin' || pathname.startsWith('/super-admin/');
}

export function isOwnerPath(pathname) {
  return pathname === '/owner' || pathname.startsWith('/owner/');
}

export function isAccountPath(pathname) {
  return pathname === '/account' || pathname.startsWith('/account/');
}

export function isPathAllowedForRole(pathname, role) {
  const cleanPath = (pathname || '/').split('?')[0].split('#')[0];
  if (isSuperAdminPath(cleanPath)) {
    return role === 'super_admin';
  }
  if (isOwnerPath(cleanPath)) {
    return role === 'gym_owner';
  }
  if (isAccountPath(cleanPath)) {
    return GYM_STAFF_OR_MEMBER_ROLES.has(role);
  }
  return true;
}

export function resolvePostLoginRedirect(role, nextParam) {
  const safeNext = sanitizeNextPath(nextParam);
  if (safeNext && safeNext !== '/' && isPathAllowedForRole(safeNext, role)) {
    return safeNext;
  }
  return getDefaultRouteForRole(role);
}

export function parseSuperAdminGymId(pathname) {
  const match = (pathname || '').match(/^\/super-admin\/gyms\/([^/]+)\/?$/i);
  if (!match) return null;
  try {
    const decoded = decodeURIComponent(match[1]).trim();
    return decoded || null;
  } catch {
    return match[1].trim() || null;
  }
}

export function superAdminGymDetailPath(gymId) {
  return `/super-admin/gyms/${encodeURIComponent(gymId)}`;
}

export function parseSuperAdminSection(pathname) {
  if (parseSuperAdminGymId(pathname)) {
    return 'gyms';
  }
  const stripped = (pathname || '')
    .replace(/^\/super-admin\/?/i, '')
    .replace(/\/+$/g, '')
    .toLowerCase();
  if (!stripped || stripped === 'dashboard' || stripped === 'overview') {
    return 'overview';
  }
  if (SUPER_ADMIN_SECTION_SET.has(stripped)) {
    return stripped;
  }
  return 'overview';
}

export function superAdminSectionToPath(section) {
  if (!section || section === 'overview') {
    return '/super-admin/dashboard';
  }
  return `/super-admin/${section}`;
}
