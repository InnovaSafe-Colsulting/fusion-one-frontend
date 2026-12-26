import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { Combo, PaginatedCombos } from '../models/combo.model';

@Injectable({ providedIn: 'root' })
export class ComboService {
  private api = inject(ApiService);

  search(name?: string, page = 1): Observable<PaginatedCombos> {
    const params: Record<string, string | number> = { page };
    if (name) params['name'] = name;
    return this.api.get<any>('combos', params).pipe(
      map(r => {
        if (Array.isArray(r)) return { data: r, current_page: 1, last_page: 1, per_page: r.length, total: r.length };
        const data = r?.data ?? r;
        return Array.isArray(data) ? { data, current_page: 1, last_page: 1, per_page: data.length, total: data.length } : data;
      })
    );
  }

  getById(id: number): Observable<Combo> {
    return this.api.get<any>(`combos/${id}`).pipe(map(r => r?.data ?? r));
  }

  create(body: any): Observable<Combo> {
    return this.api.post<any>('combos', body).pipe(map(r => r?.data ?? r));
  }

  update(id: number, body: any): Observable<Combo> {
    return this.api.put<any>(`combos/${id}`, body).pipe(map(r => r?.data ?? r));
  }

  toggleStatus(id: number): Observable<Combo> {
    return this.api.patch<any>(`combos/${id}/status`, {}).pipe(map(r => r?.data ?? r));
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`combos/${id}`);
  }

  downloadTemplate(): Observable<Blob> {
    return this.api.getBlob('combos/template');
  }

  bulkImport(file: File): Observable<any> {
    const form = new FormData();
    form.append('file', file);
    return this.api.postForm<any>('combos/import', form);
  }
}
