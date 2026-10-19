import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';
import { ProductType } from '../models/product-type.model';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Injectable({ providedIn: 'root' })
export class ProductTypeService {
  private api = inject(ApiService);

  getAll(): Observable<ProductType[]> {
    return this.api.get<any>('product-types').pipe(
      map(r => {
        const result = r?.data ?? r;
        return Array.isArray(result) ? result : [];
      })
    );
  }

  create(body: Partial<ProductType>): Observable<ProductType> {
    return this.api.post<any>('product-types', body).pipe(map(r => r.data ?? r));
  }

  update(id: number, body: Partial<ProductType>): Observable<ProductType> {
    return this.api.put<any>(`product-types/${id}`, body).pipe(map(r => r.data ?? r));
  }

  toggleStatus(id: number): Observable<ProductType> {
    return this.api.patch<any>(`product-types/${id}/status`, {}).pipe(map(r => r.data ?? r));
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`product-types/${id}`);
  }
}
