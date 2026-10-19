import { Injectable, inject } from '@angular/core';
import { Observable, map, of, catchError } from 'rxjs';
import { ApiService } from './api.service';
import { Warehouse, WarehouseType } from '../models/warehouse.model';

@Injectable({ providedIn: 'root' })
export class WarehouseService {
  private api = inject(ApiService);

  // ── Warehouses ──
  getAll(): Observable<Warehouse[]> {
    return this.api.get<any>('warehouses').pipe(
      map(r => Array.isArray(r) ? r : (r?.data ?? [])),
      catchError(() => of([]))
    );
  }

  getActive(): Observable<Warehouse[]> {
    return this.api.get<any>('warehouses/active').pipe(
      map(r => Array.isArray(r) ? r : (r?.data ?? [])),
      catchError(() => of([]))
    );
  }

  create(body: Partial<Warehouse>): Observable<Warehouse> {
    return this.api.post<any>('warehouses', body).pipe(map(r => r?.data ?? r));
  }

  update(id: number, body: Partial<Warehouse>): Observable<Warehouse> {
    return this.api.put<any>(`warehouses/${id}`, body).pipe(map(r => r?.data ?? r));
  }

  toggleStatus(id: number): Observable<Warehouse> {
    return this.api.patch<any>(`warehouses/${id}/status`, {}).pipe(map(r => r?.data ?? r));
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`warehouses/${id}`);
  }

  // ── Warehouse Types ──
  getAllTypes(): Observable<WarehouseType[]> {
    return this.api.get<any>('warehouse-types').pipe(
      map(r => Array.isArray(r) ? r : (r?.data ?? [])),
      catchError(() => of([]))
    );
  }

  createType(body: Partial<WarehouseType>): Observable<WarehouseType> {
    return this.api.post<any>('warehouse-types', body).pipe(map(r => r?.data ?? r));
  }

  updateType(id: number, body: Partial<WarehouseType>): Observable<WarehouseType> {
    return this.api.put<any>(`warehouse-types/${id}`, body).pipe(map(r => r?.data ?? r));
  }

  toggleTypeStatus(id: number): Observable<WarehouseType> {
    return this.api.patch<any>(`warehouse-types/${id}/status`, {}).pipe(map(r => r?.data ?? r));
  }

  deleteType(id: number): Observable<void> {
    return this.api.delete<void>(`warehouse-types/${id}`);
  }
}
