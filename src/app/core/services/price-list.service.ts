import { Injectable, inject } from '@angular/core';
import { Observable, map, of, catchError } from 'rxjs';
import { ApiService } from './api.service';
import { PriceList, PriceListItem } from '../models/price-list.model';

export interface ActiveCustomer {
  id: number;
  first_name: string;
  last_name: string;
  document_number?: string;
  phone?: string;
}

export interface ActiveTable {
  id: number;
  name: string;
  capacity?: number;
  status?: string;
}

@Injectable({ providedIn: 'root' })
export class PriceListService {
  private api = inject(ApiService);

  // ── Price Lists ──
  getAll(): Observable<PriceList[]> {
    return this.api.get<any>('price-lists').pipe(
      map(r => Array.isArray(r) ? r : (r?.data ?? [])),
      catchError(() => of([]))
    );
  }

  getById(id: number): Observable<PriceList> {
    return this.api.get<any>(`price-lists/${id}`).pipe(map(r => r?.data ?? r));
  }

  create(body: Partial<PriceList>): Observable<PriceList> {
    return this.api.post<any>('price-lists', body).pipe(map(r => r?.data ?? r));
  }

  update(id: number, body: Partial<PriceList>): Observable<PriceList> {
    return this.api.put<any>(`price-lists/${id}`, body).pipe(map(r => r?.data ?? r));
  }

  toggleStatus(id: number): Observable<PriceList> {
    return this.api.patch<any>(`price-lists/${id}/status`, {}).pipe(map(r => r?.data ?? r));
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`price-lists/${id}`);
  }

  // ── Price List Items ──
  getItems(price_list_id: number): Observable<PriceListItem[]> {
    return this.api.get<any>('price-list-items', { price_list_id }).pipe(
      map(r => Array.isArray(r) ? r : (r?.data ?? [])),
      catchError(() => of([]))
    );
  }

  getEntityTypes(): Observable<string[]> {
    return this.api.get<any>('price-list-items/entity-types').pipe(
      map(r => r?.data ?? r ?? []),
      catchError(() => of([]))
    );
  }

  createItem(body: { price_list_id: number; entity_type: string; entity_id: number; price: number }): Observable<PriceListItem> {
    return this.api.post<any>('price-list-items', body).pipe(map(r => r?.data ?? r));
  }

  updateItem(id: number, body: Partial<{ price_list_id: number; entity_type: string; entity_id: number; price: number }>): Observable<PriceListItem> {
    return this.api.put<any>(`price-list-items/${id}`, body).pipe(map(r => r?.data ?? r));
  }

  deleteItem(id: number): Observable<void> {
    return this.api.delete<void>(`price-list-items/${id}`);
  }

  // ── Entity selects ──
  getActiveCustomers(): Observable<ActiveCustomer[]> {
    return this.api.get<any>('customers/active').pipe(
      map(r => Array.isArray(r) ? r : (r?.data ?? [])),
      catchError(() => of([]))
    );
  }

  getActiveTables(): Observable<ActiveTable[]> {
    return this.api.get<any>('restaurant-tables/active').pipe(
      map(r => Array.isArray(r) ? r : (r?.data ?? [])),
      catchError(() => of([]))
    );
  }
}
