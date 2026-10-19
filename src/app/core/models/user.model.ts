import type { Role } from './role.model';

export type { Role };

export interface User {
  id: number;
  tenant_id: number;
  first_name: string;
  last_name: string;
  email: string;
  cellphone: string;
  city_id: number;
  is_active: boolean;
  last_login_at: string | null;
  city?: { id: number; name: string };
  roles?: Role[];
}
