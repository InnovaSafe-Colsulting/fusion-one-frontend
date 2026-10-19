export interface Product {
  id: number;
  name: string;
  sku: string;
  barcode?: string;
  description?: string;
  category_id: number;
  category_name: string;
  type_product_id: number;
  product_type_name: string;
  cost: number;
  price: number;
  is_active: boolean;
}

export interface PaginatedProducts {
  current_page: number;
  data: Product[];
  last_page: number;
  per_page: number;
  total: number;
}
