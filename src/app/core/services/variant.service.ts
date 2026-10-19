import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { Variant, PaginatedVariants, VariantFilters } from '../models/variant.model';

@Injectable({ providedIn: 'root' })
export class VariantService {
  private api = inject(ApiService);

  search(filters: VariantFilters, page = 1): Observable<PaginatedVariants> {
    const params: Record<string, string | number> = { page };
    if (filters.name)       params['name']       = filters.name;
    if (filters.product_id) params['product_id'] = filters.product_id;
    return this.api.get<any>('product-variants', params).pipe(
      map(r => {
        if (Array.isArray(r)) {
          return { data: r, current_page: 1, last_page: 1, per_page: r.length, total: r.length };
        }
        const data = r?.data ?? r;
        return Array.isArray(data)
          ? { data, current_page: 1, last_page: 1, per_page: data.length, total: data.length }
          : data;
      })
    );
  }

  getById(id: number): Observable<Variant> {
    return this.api.get<any>(`product-variants/${id}`).pipe(map(r => r?.data ?? r));
  }

  create(body: Partial<Variant>): Observable<Variant> {
    return this.api.post<any>('product-variants', body).pipe(map(r => r?.data ?? r));
  }

  update(id: number, body: Partial<Variant>): Observable<Variant> {
    return this.api.put<any>(`product-variants/${id}`, body).pipe(map(r => r?.data ?? r));
  }

  toggleStatus(id: number): Observable<Variant> {
    return this.api.patch<any>(`product-variants/${id}/status`, {}).pipe(map(r => r?.data ?? r));
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`product-variants/${id}`);
  }

  downloadTemplate(): Observable<Blob> {
    return this.api.getBlob('product-variants/template');
  }

  bulkImport(file: File): Observable<{ message: string }> {
    const fd = new FormData();
    fd.append('file', file);
    return this.api.postForm<{ message: string }>('product-variants/bulk-import', fd);
  }
}
