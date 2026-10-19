export interface RecipeIngredientItem {
  ingredient_id: number;
  quantity: number;
  unit: string;
  total: number;
  ingredient?: { id: number; name: string; unit: string };
}

export interface Recipe {
  id: number;
  name: string;
  description?: string;
  is_active: boolean;
  ingredients_count?: number;
  ingredients?: RecipeIngredientItem[];
}

export interface PaginatedRecipes {
  current_page: number;
  data: Recipe[];
  last_page: number;
  per_page: number;
  total: number;
}
