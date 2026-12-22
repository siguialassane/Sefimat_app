export function getUserLabel(idOrEmail) {
  if (!idOrEmail) return '—';
  return String(idOrEmail);
}


export const ROLE_ROUTES = {
  secretaire: '/admin/dashboard',
  financier: '/finance/dashboard',
  scientifique: '/scientifique/dashboard',
  president: '/admin/President',
  manager: '/manager/dashboard',
  manager_section: '/manager/dashboard',
};

/**
 * Obtient la route par défaut pour un rôle
 * @param {string} role 
 * @returns {string}
 */
export function getDefaultRoute(role) {
  return ROLE_ROUTES[role] || '/dashboard';
}
