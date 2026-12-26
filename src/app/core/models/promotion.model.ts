export type PromotionType = 'percentage' | 'fixed' | '2x1' | 'free_product';

export interface PromotionProduct {
  id: number;
  name: string;
  price: number;
}

export interface Promotion {
  id: number;
  name: string;
  description?: string;
  type: PromotionType;
  value: string | number;
  max_amount?: number | null;
  min_order_total?: number | null;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  products_count?: number;
  products?: PromotionProduct[];
}

export interface PaginatedPromotions {
  current_page: number;
  data: Promotion[];
  last_page: number;
  per_page: number;
  total: number;
}
