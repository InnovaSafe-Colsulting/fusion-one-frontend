export interface Inventory {
  id: number;
  warehouse_id: number;
  product_id: number;
  quantity: string | number;
  reserved_quantity: string | number;
  average_cost: string | number;
  min_stock?: string | number;
  reserved_at?: string | null;
}

export interface InventoryMovement {
  id: number;
  warehouse_id: number;
  product_id: number;
  user_id: number;
  type: 'in' | 'out' | 'adjustment' | 'transfer' | 'exit';
  quantity: string | number;
  unit_cost?: string | number;
  reference_type?: string;
  reference_id?: number;
  notes?: string;
  created_at?: string;
}
