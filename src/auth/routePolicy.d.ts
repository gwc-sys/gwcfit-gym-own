import type { UserRole } from './types';
import type { SectionRoute } from '../features/super-admin/types';

export declare const SUPER_ADMIN_SECTIONS: readonly SectionRoute[];
export declare function getDefaultRouteForRole(role: UserRole | string | null | undefined): string;
export declare function sanitizeNextPath(nextParam: string | null | undefined): string | null;
export declare function isSuperAdminPath(pathname: string): boolean;
export declare function isOwnerPath(pathname: string): boolean;
export declare function isAccountPath(pathname: string): boolean;
export declare function isPathAllowedForRole(pathname: string, role: UserRole | string | null | undefined): boolean;
export declare function resolvePostLoginRedirect(
  role: UserRole | string | null | undefined,
  nextParam?: string | null,
): string;
export declare function parseSuperAdminGymId(pathname: string): string | null;
export declare function superAdminGymDetailPath(gymId: string): string;
export declare function parseSuperAdminSection(pathname: string): SectionRoute;
export declare function superAdminSectionToPath(section: SectionRoute): string;
