import { Injectable, inject } from '@angular/core';
import { Observable, map, of, catchError } from 'rxjs';
import { ApiService } from './api.service';
import { Inventory, InventoryMovement, InventoryStock } from '../models/inventory.model';

@Injectable({ providedIn: 'root' })
export class InventoryService {
  private api = inject(ApiService);

  // ── Inventory ──
  getAll(): Observable<Inventory[]> {
    return this.api.get<any>('inventory').pipe(
      map(r => Array.isArray(r) ? r : (r?.data ?? [])),
      catchError(() => of([]))
    );
  }

  getById(id: number): Observable<Inventory> {
    return this.api.get<any>(`inventory/${id}`).pipe(map(r => r?.data ?? r));
  }

  getByProductAndWarehouse(productId: number, warehouseId: number): Observable<Inventory | null> {
    return this.api.get<any>(`inventory?product_id=${productId}&warehouse_id=${warehouseId}`).pipe(
      map(r => r?.data ?? r ?? null),
      catchError(() => of(null))
    );
  }

  getByProductId(productId: number): Observable<Inventory | null> {
    return this.api.get<any>(`inventory/${productId}`).pipe(
      map(r => r?.data ?? r),
      catchError(() => of(null))
    );
  }

  getTotalAverageCost(): Observable<number> {
    return this.api.get<any>('inventory/total-average-cost').pipe(
      map(r => +(r?.total_average_cost ?? 0)),
      catchError(() => of(0))
    );
  }

  create(body: Partial<Inventory>): Observable<Inventory> {
    return this.api.post<any>('inventory', body).pipe(map(r => r?.data ?? r));
  }

  update(id: number, body: Partial<Inventory>): Observable<Inventory> {
    return this.api.put<any>(`inventory/${id}`, body).pipe(map(r => r?.data ?? r));
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`inventory/${id}`);
  }

  patchQuantities(id: number, body: { quantity?: number; reserved_quantity?: number; reserved_at?: string | null }): Observable<Inventory> {
    return this.api.patch<any>(`inventory/${id}/quantities`, body).pipe(map(r => r?.data ?? r));
  }

  getStock(search?: string): Observable<InventoryStock[]> {
    const q = search ? `?search=${encodeURIComponent(search)}` : '';
    return this.api.get<any>(`inventory/stock${q}`).pipe(
      map(r => r?.data ?? []),
      catchError(() => of([]))
    );
  }

  // ── Inventory Movements ──
  getAllMovements(): Observable<InventoryMovement[]> {
    return this.api.get<any>('inventory-movements').pipe(
      map(r => Array.isArray(r) ? r : (r?.data ?? [])),
      catchError(() => of([]))
    );
  }

  createMovement(body: Partial<InventoryMovement>): Observable<InventoryMovement> {
    return this.api.post<any>('inventory-movements', body).pipe(map(r => r?.data ?? r));
  }

  deleteMovement(id: number): Observable<void> {
    return this.api.delete<void>(`inventory-movements/${id}`);
  }
}
