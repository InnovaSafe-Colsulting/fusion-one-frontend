export interface Ingredient {
  id: number;
  name: string;
  sku?: string;
  unit: string;
  cost: number;
  category_id?: number | null;
  category_name?: string;
  is_active: boolean;
}

export interface PaginatedIngredients {
  current_page: number;
  data: Ingredient[];
  last_page: number;
  per_page: number;
  total: number;
}
