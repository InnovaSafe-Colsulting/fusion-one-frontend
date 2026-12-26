import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiService } from '../../../core/services/api.service';
import { BranchStateService } from '../../../core/services/branch-state.service';

export type TableStatus = 'available' | 'occupied' | 'reserved' | 'maintenance';

export interface RestaurantTable {
  id: number;
  name: string;
  area: string | null;
  capacity: number;
  status: TableStatus;
}

export interface TableStatusDetail {
  occupied: boolean;
  guests: number | null;
  occupied_since: string | null;
  elapsed_minutes: number | null;
  waiter: string | null;
  total: number | null;
  order_id: number | null;
}

export interface TableAlert {
  type: 'PENDING_INVOICE' | 'UNATTENDED_TABLE';
  message: string;
}

export interface ActiveOrderItem {
  id: number;
  order_id: number;
  product_id: number;
  product_variant_id: number | null;
  quantity: string;
  unit_price: string;
  subtotal: string;
  notes: string | null;
  status: string;
}

export interface ActiveOrder {
  id: number;
  status: string;
  total: number;
  items: ActiveOrderItem[];
  alerts: TableAlert[];
}

@Injectable({ providedIn: 'root' })
export class TablesService {
  private api         = inject(ApiService);
  private branchState = inject(BranchStateService);
  private base        = 'restaurant-tables';

  private get branchId(): number {
    return this.branchState.selectedBranchId() ?? 1;
  }

  getAll(area?: string): Observable<RestaurantTable[]> {
    const params: Record<string, string> = { branch_id: String(this.branchId) };
    if (area) params['area'] = area;
    return this.api.get<RestaurantTable[]>(this.base, params);
  }

  getOne(id: number): Observable<RestaurantTable> {
    return this.api.get<RestaurantTable>(`${this.base}/${id}`);
  }

  create(body: Partial<RestaurantTable>): Observable<RestaurantTable> {
    return this.api.post<RestaurantTable>(this.base, { ...body, branch_id: this.branchId });
  }

  update(id: number, body: Partial<RestaurantTable>): Observable<RestaurantTable> {
    return this.api.put<RestaurantTable>(`${this.base}/${id}`, { ...body, branch_id: this.branchId });
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`${this.base}/${id}`);
  }

  getStatus(id: number): Observable<TableStatusDetail> {
    return this.api.get<TableStatusDetail>(`${this.base}/${id}/status`);
  }

  getActiveOrder(id: number): Observable<ActiveOrder> {
    return this.api.get<any>(`${this.base}/${id}/active-order`).pipe(
      map((res: any) => res?.order ?? res?.data ?? res)
    );
  }

  openOrder(id: number, guests: number): Observable<ActiveOrder> {
    return this.api.post<ActiveOrder>(`${this.base}/${id}/open-order`, { guests });
  }

  transfer(id: number, targetTableId: number): Observable<void> {
    return this.api.patch<void>(`${this.base}/${id}/transfer`, { target_table_id: targetTableId });
  }

  merge(id: number, sourceTableId: number): Observable<void> {
    return this.api.patch<void>(`${this.base}/${id}/merge`, { source_table_id: sourceTableId });
  }

  addItem(orderId: number, body: { product_id: number; quantity: number; product_variant_id?: number | null; notes?: string }): Observable<ActiveOrderItem> {
    return this.api.post<ActiveOrderItem>(`orders/${orderId}/items`, body);
  }

  close(id: number): Observable<void> {
    return this.api.patch<void>(`${this.base}/${id}/close`, {});
  }
}
