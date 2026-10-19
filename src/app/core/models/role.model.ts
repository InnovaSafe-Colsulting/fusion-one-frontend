export interface Role {
  id: number;
  tenant_id: number | null;
  name: string;
  slug: string;
  description: string;
  is_active: boolean;
}
