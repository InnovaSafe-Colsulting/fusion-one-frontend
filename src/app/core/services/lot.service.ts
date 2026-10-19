import { Injectable, inject } from '@angular/core';
import { Observable, map, of, catchError } from 'rxjs';
import { ApiService } from './api.service';
import { InventoryLot } from '../models/lot.model';

@Injectable({ providedIn: 'root' })
export class LotService {
  private api = inject(ApiService);

  getAll(): Observable<InventoryLot[]> {
    return this.api.get<any>('inventory-lots').pipe(
      map(r => Array.isArray(r) ? r : (r?.data ?? [])),
      catchError(() => of([]))
    );
  }

  create(body: Partial<InventoryLot>): Observable<InventoryLot> {
    return this.api.post<any>('inventory-lots', body).pipe(map(r => r?.data ?? r));
  }

  update(id: number, body: Partial<InventoryLot>): Observable<InventoryLot> {
    return this.api.put<any>(`inventory-lots/${id}`, body).pipe(map(r => r?.data ?? r));
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`inventory-lots/${id}`);
  }
}
