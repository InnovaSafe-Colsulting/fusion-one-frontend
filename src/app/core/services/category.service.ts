import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { Category, CategoryActive } from '../models/category.model';

@Injectable({ providedIn: 'root' })
export class CategoryService {
  private api = inject(ApiService);

  getAll(): Observable<Category[]> {
    return this.api.get<{ data: Category[] } | Category[]>('categories').pipe(
      map(res => Array.isArray(res) ? res : (res as any).data)
    );
  }

  getActive(): Observable<CategoryActive[]> {
    return this.api.get<any>('categories/active').pipe(
      map(res => {
        const result = Array.isArray(res) ? res : (res?.data ?? []);
        return Array.isArray(result) ? result : [];
      })
    );
  }

  getById(id: number): Observable<Category> {
    return this.api.get<{ data: Category } | Category>(`categories/${id}`).pipe(
      map(res => (res as any).data ?? res as any)
    );
  }

  create(body: Partial<Category>): Observable<Category> {
    return this.api.post<{ data: Category } | Category>('categories', body).pipe(
      map(res => (res as any).data ?? res as any)
    );
  }

  update(id: number, body: Partial<Category>): Observable<Category> {
    return this.api.put<{ data: Category } | Category>(`categories/${id}`, body).pipe(
      map(res => (res as any).data ?? res as any)
    );
  }

  toggleStatus(id: number): Observable<Category> {
    return this.api.patch<{ message: string; data: Category }>(`categories/${id}/status`, {}).pipe(
      map(res => res.data)
    );
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`categories/${id}`);
  }
}
