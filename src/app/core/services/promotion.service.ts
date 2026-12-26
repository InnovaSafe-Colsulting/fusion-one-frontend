import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { Promotion, PaginatedPromotions } from '../models/promotion.model';

@Injectable({ providedIn: 'root' })
export class PromotionService {
  private api = inject(ApiService);

  search(filters: { name?: string; type?: string } = {}, page = 1): Observable<PaginatedPromotions> {
    const params: Record<string, string | number> = { page };
    if (filters.name) params['name'] = filters.name;
    if (filters.type) params['type'] = filters.type;
    return this.api.get<any>('promotions', params).pipe(
      map(r => {
        if (Array.isArray(r)) return { data: r, current_page: 1, last_page: 1, per_page: r.length, total: r.length };
        const data = r?.data ?? r;
        return Array.isArray(data) ? { data, current_page: 1, last_page: 1, per_page: data.length, total: data.length } : data;
      })
    );
  }

  getById(id: number): Observable<Promotion> {
    return this.api.get<any>(`promotions/${id}`).pipe(map(r => r?.data ?? r));
  }

  create(body: any): Observable<Promotion> {
    return this.api.post<any>('promotions', body).pipe(map(r => r?.data ?? r));
  }

  update(id: number, body: any): Observable<Promotion> {
    return this.api.put<any>(`promotions/${id}`, body).pipe(map(r => r?.data ?? r));
  }

  toggleStatus(id: number): Observable<Promotion> {
    return this.api.patch<any>(`promotions/${id}/status`, {}).pipe(map(r => r?.data ?? r));
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`promotions/${id}`);
  }

  saveDiscounts(body: any): Observable<any> {
    return this.api.post<any>('discounts', body).pipe(map(r => r?.data ?? r));
  }
}
