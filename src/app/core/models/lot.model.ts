export type ExpirationFlag = 'expired' | 'expires_30' | 'expires_60' | 'expires_90' | 'ok' | 'no_expiration';

export interface InventoryLot {
  id: number;
  warehouse_id: number;
  product_id: number;
  product_name?: string;
  sku?: string;
  lot_number: string;
  quantity: string | number;
  expiration_date?: string | null;
  unit_cost?: string | number | null;
  stock_quantity?: string | number;
  expiration_flag?: ExpirationFlag;
}
