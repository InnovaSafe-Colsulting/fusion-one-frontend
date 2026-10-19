export interface WarehouseType {
  id: number;
  name: string;
  slug: string;
  description?: string;
  is_system: boolean;
  is_active: boolean;
}

export interface Warehouse {
  id: number;
  branch_id: number;
  name: string;
  code: string;
  warehouse_type_id: number;
  is_active: boolean;
}
