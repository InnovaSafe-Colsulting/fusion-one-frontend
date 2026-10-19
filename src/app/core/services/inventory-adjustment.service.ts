import { Injectable, inject } from '@angular/core';
import { Observable, map, of, catchError } from 'rxjs';
import { ApiService } from './api.service';
import { InventoryAdjustment, InventoryAdjustmentItem } from '../models/inventory-adjustment.model';

@Injectable({ providedIn: 'root' })
export class InventoryAdjustmentService {
  private api = inject(ApiService);

  // ── Adjustments ──
  getAll(): Observable<InventoryAdjustment[]> {
    return this.api.get<any>('inventory-adjustments').pipe(
      map(r => Array.isArray(r) ? r : (r?.data ?? [])),
      catchError(() => of([]))
    );
  }

  getActiveItems(): Observable<InventoryAdjustmentItem[]> {
    return this.api.get<any>('inventory-adjustments/active-items').pipe(
      map(r => Array.isArray(r) ? r : (r?.data ?? [])),
      catchError(() => of([]))
    );
  }

  create(body: Partial<InventoryAdjustment>): Observable<InventoryAdjustment> {
    return this.api.post<any>('inventory-adjustments', body).pipe(map(r => r?.data ?? r));
  }

  update(id: number, body: Partial<InventoryAdjustment>): Observable<InventoryAdjustment> {
    return this.api.put<any>(`inventory-adjustments/${id}`, body).pipe(map(r => r?.data ?? r));
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`inventory-adjustments/${id}`);
  }

  // ── Adjustment Items ──
  createItem(body: Partial<InventoryAdjustmentItem>): Observable<InventoryAdjustmentItem> {
    return this.api.post<any>('inventory-adjustment-items', body).pipe(map(r => r?.data ?? r));
  }

  updateItem(id: number, body: Partial<InventoryAdjustmentItem>): Observable<InventoryAdjustmentItem> {
    return this.api.put<any>(`inventory-adjustment-items/${id}`, body).pipe(map(r => r?.data ?? r));
  }

  deleteItem(id: number): Observable<void> {
    return this.api.delete<void>(`inventory-adjustment-items/${id}`);
  }
}
