export interface ComboItemProduct {
  id: number;
  name: string;
  price: number;
}

export interface ComboItem {
  id?: number;
  product_id: number;
  quantity: number;
  product?: ComboItemProduct;
}

export interface Combo {
  id: number;
  name: string;
  description?: string;
  price: string | number;
  is_active: boolean;
  items_count?: number;
  items?: ComboItem[];
}

export interface PaginatedCombos {
  current_page: number;
  data: Combo[];
  last_page: number;
  per_page: number;
  total: number;
}
