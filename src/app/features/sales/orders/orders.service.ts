import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { BranchStateService } from '../../../core/services/branch-state.service';

export type OrderStatus = 'open' | 'in_progress' | 'ready' | 'closed' | 'cancelled';
export type OrderType   = 'table' | 'takeaway' | 'delivery';
export type ItemStatus  = 'pending' | 'in_progress' | 'ready' | 'delivered' | 'cancelled';

export interface OrderItem {
  id?: number;
  product_id: number;
  product_variant_id?: number | null;
  quantity: number;
  unit_price: number;
  discount?: number;
  subtotal?: number;
  notes?: string;
  status?: ItemStatus;
}

export interface Order {
  id: number;
  branch_id: number;
  user_id: number | null;
  customer_id: number | null;
  table_id: number | null;
  order_number: number;
  type: OrderType;
  status: OrderStatus;
  subtotal: string;
  discount: string;
  tax: string;
  tip: string;
  total: string;
  notes: string | null;
  opened_at: string | null;
  closed_at: string | null;
  items?: OrderItem[];
  user?: { id: number; first_name: string; last_name: string };
  table?: { id: number; name: string };
  customer?: { id: number; first_name: string; last_name: string };
}

export interface Customer {
  id: number;
  first_name: string;
  last_name: string;
  email?: string;
  phone?: string;
  document_type?: string;
  document_number?: string;
  birthdate?: string;
  comments?: string;
  is_active?: boolean;
}

export interface OrderFilters {
  status?: string;
  type?: string;
  table_id?: number;
}

@Injectable({ providedIn: 'root' })
export class OrdersService {
  private api         = inject(ApiService);
  private branchState = inject(BranchStateService);

  private get branchId(): number {
    return this.branchState.selectedBranchId() ?? 1;
  }

  getAll(filters: OrderFilters = {}): Observable<Order[]> {
    const params: Record<string, string> = { branch_id: String(this.branchId) };
    if (filters.status)   params['status']   = filters.status;
    if (filters.type)     params['type']     = filters.type;
    if (filters.table_id) params['table_id'] = String(filters.table_id);
    return this.api.get<Order[]>('orders', params);
  }

  getOne(id: number): Observable<Order> {
    return this.api.get<Order>(`orders/${id}`);
  }

  create(body: Partial<Order> & { items?: OrderItem[] }): Observable<Order> {
    return this.api.post<Order>('orders', { ...body, branch_id: this.branchId });
  }

  update(id: number, body: Partial<Order> & { items?: OrderItem[] }): Observable<Order> {
    return this.api.put<Order>(`orders/${id}`, { ...body, branch_id: this.branchId });
  }

  patchField(id: number, field: string, value: any): Observable<Order> {
    return this.api.patch<Order>(`orders/${id}/field`, { field, value });
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`orders/${id}`);
  }

  addItem(id: number, item: OrderItem): Observable<OrderItem> {
    return this.api.post<OrderItem>(`orders/${id}/items`, item);
  }

  getCustomers(): Observable<Customer[]> {
    return this.api.get<Customer[]>('customers/active');
  }

  createCustomer(body: Partial<Customer>): Observable<Customer> {
    return this.api.post<Customer>('customers', body);
  }
}
