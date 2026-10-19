export interface Branch {
  id: number;
  tenant_id: number;
  name: string;
  code: string;
  address: string;
  phone: string;
  email: string;
  city_id: number;
  city?: { id: number; name: string };
  is_active: boolean;
}
