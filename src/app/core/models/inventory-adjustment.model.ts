export interface InventoryAdjustment {
  id: number;
  tenant_id?: number;
  warehouse_id: number;
  user_id?: number;
  reason?: string;
  status: string;
  created_at?: string;
}

export interface InventoryAdjustmentItem {
  id: number;
  adjustment_id: number;
  product_id: number;
  previous_quantity: string | number;
  new_quantity: string | number;
  difference: string | number;
}
