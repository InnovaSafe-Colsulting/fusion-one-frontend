export interface ModifierOption {
  id?: number;
  name: string;
  price: string | number;
  is_active?: boolean;
}

export interface Modifier {
  id: number;
  name: string;
  selection_type: 'single' | 'multiple';
  min_selection: number;
  max_selection: number;
  is_active: boolean;
  options_count?: number;
  options?: ModifierOption[];
}

export interface PaginatedModifiers {
  current_page: number;
  data: Modifier[];
  last_page: number;
  per_page: number;
  total: number;
}
