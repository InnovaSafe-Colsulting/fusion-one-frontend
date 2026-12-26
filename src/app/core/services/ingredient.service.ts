import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { Ingredient, PaginatedIngredients } from '../models/ingredient.model';

@Injectable({ providedIn: 'root' })
export class IngredientService {
  private api = inject(ApiService);

  search(name?: string, page = 1): Observable<PaginatedIngredients> {
    const params: Record<string, string | number> = { page };
    if (name) params['name'] = name;
    return this.api.get<any>('ingredients', params).pipe(
      map(r => {
        if (Array.isArray(r)) return { data: r, current_page: 1, last_page: 1, per_page: r.length, total: r.length };
        const data = r?.data ?? r;
        return Array.isArray(data) ? { data, current_page: 1, last_page: 1, per_page: data.length, total: data.length } : data;
      })
    );
  }

  getActive(): Observable<Ingredient[]> {
    return this.api.get<any>('ingredients/active').pipe(
      map(r => Array.isArray(r) ? r : (r?.data ?? []))
    );
  }

  create(body: Partial<Ingredient>): Observable<Ingredient> {
    return this.api.post<any>('ingredients', body).pipe(map(r => r?.data ?? r));
  }

  update(id: number, body: Partial<Ingredient>): Observable<Ingredient> {
    return this.api.put<any>(`ingredients/${id}`, body).pipe(map(r => r?.data ?? r));
  }

  toggleStatus(id: number): Observable<Ingredient> {
    return this.api.patch<any>(`ingredients/${id}/status`, {}).pipe(map(r => r?.data ?? r));
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`ingredients/${id}`);
  }

  downloadTemplate(): Observable<Blob> {
    return this.api.getBlob('ingredients/template');
  }

  bulkImport(file: File): Observable<any> {
    const form = new FormData();
    form.append('file', file);
    return this.api.postForm<any>('ingredients/import', form);
  }
}
