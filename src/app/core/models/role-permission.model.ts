export interface RolePermission {
  id: number;
  role_id: number;
  permission_id: number;
  module_id: number;
  role?: { id: number; name: string; slug: string };
  permission?: { id: number; name: string; action: string };
  module?: { id: number; name: string; slug: string };
}
