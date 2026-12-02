type Permission = {
  module: string;
  actions: string[];
};

export function hasPermission(
  permissions: Permission[],
  module: string,
  action: string,
): boolean {
  return permissions.some((perm) => {
    // 🔥 Super admin
    if (perm.module === '*' && perm.actions.includes('*')) {
      return true;
    }
    

    // 🔥 Module wildcard
    if (perm.module === '*' && perm.actions.includes(action)) {
      return true;
    }

    // 🔥 Module match
    if (perm.module === module) {
      // Action wildcard
      if (perm.actions.includes('*')) {
        return true;
      }

      // Exact action
      if (perm.actions.includes(action)) {
        return true;
      }
    }

    return false;
  });
}


/**
 * A `user:<action>` check for the User Management screens (Admin always
 * passes). Which users it applies to is decided by the backend: everyone
 * with `user:all_users` ("HR All Users"), otherwise only the user's team.
 */
export function canUserAction(action: string): boolean {
  try {
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    if (user?.role?.name === 'Admin' || user?.role?.isSuperAdmin) return true;
    const permissions = JSON.parse(localStorage.getItem('permissions') || '[]');
    return hasPermission(permissions, 'user', action);
  } catch {
    return false;
  }
}

/** An `hr:<action>` check (Admin always passes), e.g. offer_letters, joining, promotion_letters. */
export function canHrAction(action: string): boolean {
  try {
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    if (user?.role?.name === 'Admin' || user?.role?.isSuperAdmin) return true;
    const permissions = JSON.parse(localStorage.getItem('permissions') || '[]');
    return hasPermission(permissions, 'hr', action);
  } catch {
    return false;
  }
}

/** Employee onboarding (links, review, approve): Admin or `user:onboarding`. Mirrors UserLogic.canManageOnboarding. */
export function canManageOnboarding(): boolean {
  return canUserAction('onboarding');
}
