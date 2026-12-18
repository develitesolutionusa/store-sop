import type { Role } from '@/src/types/domain';
import type { EmployeeTab } from '@/src/features/employee/employee-app';
import type { AdminTab } from '@/src/features/admin/admin-app';
import type { SuperTab } from '@/src/features/super/super-app';

export function homePathForRole(role: Role): string {
  if (role === 'super_admin') return '/super';
  if (role === 'admin') return '/admin';
  return '/app';
}

export function pathForEmployeeTab(tab: EmployeeTab): string {
  if (tab === 'today') return '/app';
  return `/app/${tab}`;
}

export function employeeTabFromPath(pathname: string): EmployeeTab {
  if (pathname.startsWith('/app/work')) return 'work';
  if (pathname.startsWith('/app/account')) return 'account';
  return 'today';
}

export function pathForAdminTab(tab: AdminTab): string {
  if (tab === 'dashboard') return '/admin';
  return `/admin/${tab}`;
}

export function adminTabFromPath(pathname: string): AdminTab {
  if (pathname.startsWith('/admin/reports')) return 'reports';
  if (pathname.startsWith('/admin/employees')) return 'employees';
  if (pathname.startsWith('/admin/tasks')) return 'tasks';
  if (pathname.startsWith('/admin/settings')) return 'settings';
  if (pathname.startsWith('/admin/audit')) return 'audit';
  if (pathname.startsWith('/admin/account')) return 'account';
  return 'dashboard';
}

export function pathForSuperTab(tab: SuperTab): string {
  if (tab === 'companies') return '/super';
  return `/super/${tab}`;
}

export function superTabFromPath(pathname: string): SuperTab {
  if (pathname.startsWith('/super/activity')) return 'activity';
  if (pathname.startsWith('/super/account')) return 'account';
  return 'companies';
}

export function isPathAllowedForRole(pathname: string, role: Role): boolean {
  if (role === 'super_admin') return pathname === '/super' || pathname.startsWith('/super/');
  if (role === 'admin') return pathname === '/admin' || pathname.startsWith('/admin/');
  return pathname === '/app' || pathname.startsWith('/app/');
}
