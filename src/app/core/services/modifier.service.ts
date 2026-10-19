import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { Modifier, PaginatedModifiers } from '../models/modifier.model';

@Injectable({ providedIn: 'root' })
export class ModifierService {
  private api = inject(ApiService);

  search(filters: { name?: string; selection_type?: string } = {}, page = 1): Observable<PaginatedModifiers> {
    const params: Record<string, string | number> = { page };
    if (filters.name)           params['name']           = filters.name;
    if (filters.selection_type) params['selection_type'] = filters.selection_type;
    return this.api.get<any>('modifiers', params).pipe(
      map(r => {
        if (Array.isArray(r)) return { data: r, current_page: 1, last_page: 1, per_page: r.length, total: r.length };
        const data = r?.data ?? r;
        return Array.isArray(data) ? { data, current_page: 1, last_page: 1, per_page: data.length, total: data.length } : data;
      })
    );
  }

  getById(id: number): Observable<Modifier> {
    return this.api.get<any>(`modifiers/${id}`).pipe(map(r => r?.data ?? r));
  }

  create(body: any): Observable<Modifier> {
    return this.api.post<any>('modifiers', body).pipe(map(r => r?.data ?? r));
  }

  update(id: number, body: any): Observable<Modifier> {
    return this.api.put<any>(`modifiers/${id}`, body).pipe(map(r => r?.data ?? r));
  }

  toggleStatus(id: number): Observable<Modifier> {
    return this.api.patch<any>(`modifiers/${id}/status`, {}).pipe(map(r => r?.data ?? r));
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`modifiers/${id}`);
  }
}
