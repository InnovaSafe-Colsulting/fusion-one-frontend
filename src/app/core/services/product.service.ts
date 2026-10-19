import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of, map } from 'rxjs';
import { ApiService } from './api.service';
import { Product, PaginatedProducts } from '../models/product.model';

export interface ActiveProduct {
  id: number;
  name: string;
  price: number;
}

export interface ProductFilters {
  name?: string;
  barcode?: string;
  category_id?: number | null;
  type_product_id?: number | null;
}

export interface BulkImportResult {
  message: string;
}

@Injectable({ providedIn: 'root' })
export class ProductService {
  private api = inject(ApiService);

  getActive(category_id?: number): Observable<ActiveProduct[]> {
    if (category_id) {
      return this.searchProducts({ category_id }, 1).pipe(
        map(r => r.data.map(p => ({ id: p.id, name: p.name, price: +p.price })))
      );
    }
    return this.api.get<any>('products/active').pipe(
      map(r => (Array.isArray(r) ? r : (r?.data ?? [])).map((p: any) => ({ ...p, price: +p.price }))),
      catchError(() => of([]))
    );
  }

  getCount(): Observable<number> {
    return this.api.get<{ count: number }>('products/count').pipe(
      map(r => r.count ?? 0),
      catchError(() => of(0))
    );
  }

  getProducts(): Observable<Product[]> {
    return this.api.get<Product[]>('products').pipe(
      catchError(() => of([]))
    );
  }

  searchProducts(filters: ProductFilters, page = 1): Observable<PaginatedProducts> {
    const params: Record<string, string> = { page: String(page) };
    if (filters.name)            params['name']            = filters.name;
    if (filters.barcode)         params['barcode']         = filters.barcode;
    if (filters.category_id)     params['category_id']     = String(filters.category_id);
    if (filters.type_product_id) params['type_product_id'] = String(filters.type_product_id);
    const query = new URLSearchParams(params).toString();
    return this.api.get<PaginatedProducts>(`products?${query}`).pipe(
      catchError(() => of({ current_page: 1, data: [], last_page: 1, per_page: 20, total: 0 }))
    );
  }

  getProduct(id: number): Observable<Product | null> {
    return this.api.get<Product>(`products/${id}`).pipe(
      catchError(() => of(null))
    );
  }

  createProduct(body: Partial<Product>): Observable<Product> {
    return this.api.post<Product>('products', body);
  }

  updateProduct(id: number, body: Partial<Product>): Observable<Product> {
    return this.api.put<Product>(`products/${id}`, body);
  }

  toggleStatus(id: number, is_active: boolean): Observable<Product> {
    return this.api.patch<Product>(`products/${id}/status`, { is_active });
  }

  bulkImport(file: File): Observable<BulkImportResult> {
    const form = new FormData();
    form.append('file', file);
    return this.api.postForm<BulkImportResult>('products/bulk-import', form);
  }

  downloadTemplate(): Observable<Blob> {
    return this.api.getBlob('products/template');
  }

  importProducts(file: File): Observable<{ created: number; errors: string[] }> {
    const form = new FormData();
    form.append('file', file);
    return this.api.postForm<{ created: number; errors: string[] }>('products/import', form);
  }

  deleteProduct(id: number): Observable<void> {
    return this.api.delete<void>(`products/${id}`);
  }
}
