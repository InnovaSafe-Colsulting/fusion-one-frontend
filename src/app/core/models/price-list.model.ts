export type PriceListType = 'product' | 'customer' | 'channel' | 'table' | 'time' | 'event';

export interface PriceList {
  id: number;
  tenant_id?: number;
  name: string;
  type: PriceListType;
  description?: string;
  is_default: boolean;
  is_active: boolean;
}

export interface PriceListItem {
  id: number;
  price_list_id: number;
  entity_id: number;
  entity_type: string;
  price: string | number;
}
