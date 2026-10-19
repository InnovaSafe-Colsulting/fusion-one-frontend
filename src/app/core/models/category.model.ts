export interface Category {
  id: number;
  name: string;
  slug: string;
  description?: string;
  is_active: boolean;
  parent_id?: number | null;
  parent?: { id: number; name: string } | null;
}

export interface CategoryActive {
  id: number;
  name: string;
}
