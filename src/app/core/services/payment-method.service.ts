import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { PaymentMethod, PaymentMethodConfig, PaymentMethodType } from '../models/payment-method.model';

@Injectable({ providedIn: 'root' })
export class PaymentMethodService {
  private api = inject(ApiService);

  getFieldValue(id: number, field: string): Observable<{ field: string; value: string }> {
    return this.api.get<{ field: string; value: string }>(`payment-methods/${id}/field-value`, { field });
  }

  getAll(): Observable<PaymentMethod[]> {
    return this.api.get<{ data: PaymentMethod[] }>('payment-methods').pipe(map(res => res.data ?? res as any));
  }

  getById(id: number): Observable<PaymentMethod> {
    return this.api.get<{ data: PaymentMethod }>(`payment-methods/${id}`).pipe(map(res => res.data ?? res as any));
  }

  getTypes(): Observable<PaymentMethodType[]> {
    return this.api.get<{ data: PaymentMethodType[] } | PaymentMethodType[]>('payment-methods/types').pipe(
      map(res => Array.isArray(res) ? res : (res as any).data)
    );
  }

  create(body: Partial<PaymentMethod>): Observable<PaymentMethod> {
    return this.api.post<{ data: PaymentMethod }>('payment-methods', body).pipe(map(res => res.data ?? res as any));
  }

  update(id: number, body: Partial<PaymentMethod>): Observable<PaymentMethod> {
    return this.api.put<{ data: PaymentMethod }>(`payment-methods/${id}`, body).pipe(map(res => res.data ?? res as any));
  }

  toggleStatus(id: number, is_active: boolean): Observable<PaymentMethod> {
    return this.api.patch<{ message: string; data: PaymentMethod }>(`payment-methods/${id}/status`, { is_active })
      .pipe(map(res => res.data));
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`payment-methods/${id}`);
  }

  updateConfig(id: number, body: { payment_method_id: number; key: string; value: string; is_active: boolean }): Observable<PaymentMethodConfig> {
    return this.api.put<PaymentMethodConfig>(`payment-method-configs/${id}`, body);
  }

  getConfigs(payment_method_id: number): Observable<PaymentMethodConfig[]> {
    return this.api.get<PaymentMethodConfig[]>('payment-method-configs', { payment_method_id });
  }

  createConfig(body: { payment_method_id: number; key: string; value: string; is_active: boolean }): Observable<PaymentMethodConfig> {
    return this.api.post<PaymentMethodConfig>('payment-method-configs', body);
  }
}
