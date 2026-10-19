export interface Variant {
  id: number;
  product_id: number;
  name: string;
  sku: string;
  barcode?: string;
  price: number;
  cost: number;
  is_active: boolean;
}

export interface PaginatedVariants {
  current_page: number;
  data: Variant[];
  last_page: number;
  per_page: number;
  total: number;
}

export interface VariantFilters {
  name?: string;
  product_id?: number | null;
}
