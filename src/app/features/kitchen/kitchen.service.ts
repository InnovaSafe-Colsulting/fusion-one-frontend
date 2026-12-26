import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { BranchStateService } from '../../core/services/branch-state.service';
import { ProductService, ActiveProduct } from '../../core/services/product.service';
import { CategoryService } from '../../core/services/category.service';
import { CategoryActive } from '../../core/models/category.model';
import { TenantService } from '../../core/services/tenant.service';

export interface DishIngredient {
  id?: number;
  dish_id?: number;
  product_id: number;
  quantity: string | number;
  unit: string;
  total: string | number;
  is_active?: boolean;
  product?: { id: number; name: string };
}

export interface Dish {
  id: number;
  branch_id: number;
  category_id: number | null;
  name: string;
  description: string | null;
  preparation_time: number;
  status: 'active' | 'inactive';
  category?: { id: number; name: string };
  ingredients: DishIngredient[];
}

export interface DishBody {
  branch_id: number;
  category_id?: number | null;
  name: string;
  description?: string;
  preparation_time: number;
  status?: string;
  ingredients?: { product_id: number; quantity: number; unit: string; total: number }[];
}

export interface KitchenOrderItem {
  id: number;
  product: { id: number; name: string; price: string };
  quantity: string;
}

export interface KitchenOrder {
  id: number;
  branch_id: number;
  order_id: number;
  status: 'received' | 'started' | 'ready' | 'delivered';
  priority: number;
  received_at: string | null;
  started_at: string | null;
  ready_at: string | null;
  delivered_at: string | null;
  order: {
    id: number;
    order_number: number;
    table: { id: number; name: string } | null;
    items: KitchenOrderItem[];
  };
}

@Injectable({ providedIn: 'root' })
export class KitchenService {
  private api         = inject(ApiService);
  private branchState = inject(BranchStateService);
  private productSvc  = inject(ProductService);
  private categorySvc = inject(CategoryService);
  private tenantSvc   = inject(TenantService);

  get branchId(): number { return this.branchState.selectedBranchId() ?? 1; }

  // Dishes
  getDishes(): Observable<Dish[]> {
    return this.api.get<Dish[]>('dishes', { branch_id: this.branchId });
  }

  createDish(body: DishBody): Observable<Dish> {
    return this.api.post<Dish>('dishes', body);
  }

  updateDish(id: number, body: DishBody): Observable<Dish> {
    return this.api.put<Dish>(`dishes/${id}`, body);
  }

  deleteDish(id: number): Observable<void> {
    return this.api.delete<void>(`dishes/${id}`);
  }

  toggleDishStatus(id: number): Observable<Dish> {
    return this.api.patch<Dish>(`dishes/${id}/status`, {});
  }

  prepareDish(dishId: number, kitchenOrderId: number): Observable<{ message: string }> {
    return this.api.post<{ message: string }>(`dishes/${dishId}/prepare`, { kitchen_order_id: kitchenOrderId });
  }

  // Categories
  getCategories(): Observable<CategoryActive[]> {
    return this.categorySvc.getActive();
  }

  // Products
  getProducts(): Observable<ActiveProduct[]> {
    return this.productSvc.getActive();
  }

  // Kitchen orders
  getKitchenOrders(): Observable<KitchenOrder[]> {
    return this.api.get<KitchenOrder[]>('kitchen-orders', { branch_id: this.branchId });
  }

  streamOrders(token: string): EventSource {
    const base     = this.api['base'];
    const tenantId = this.tenantSvc.getTenantId();
    return new EventSource(`${base}/kitchen-orders/stream?token=${token}&tenant_id=${tenantId}&branch_id=${this.branchId}`);
  }

  updateOrderStatus(id: number, status: string): Observable<KitchenOrder> {
    return this.api.patch<KitchenOrder>(`kitchen-orders/${id}/status`, { status });
  }
}
