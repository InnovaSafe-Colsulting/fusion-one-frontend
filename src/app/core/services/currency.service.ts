import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { Currency, CurrencyRate, CurrencyType } from '../models/currency.model';

@Injectable({ providedIn: 'root' })
export class CurrencyService {
  private api = inject(ApiService);

  getAll(): Observable<Currency[]> {
    return this.api.get<{ data: Currency[] }>('currencies').pipe(map(res => res.data ?? res as any));
  }

  getTypes(): Observable<CurrencyType[]> {
    return this.api.get<{ data: CurrencyType[] } | CurrencyType[]>('currencies/types').pipe(
      map(res => Array.isArray(res) ? res : (res as any).data)
    );
  }

  create(body: Partial<Currency>): Observable<Currency> {
    return this.api.post<{ data: Currency }>('currencies', body).pipe(map(res => res.data ?? res as any));
  }

  update(id: number, body: Partial<Currency>): Observable<Currency> {
    return this.api.put<{ data: Currency }>(`currencies/${id}`, body).pipe(map(res => res.data ?? res as any));
  }

  toggleStatus(id: number): Observable<Currency> {
    return this.api.patch<{ message: string; data: Currency }>(`currencies/${id}/status`, {})
      .pipe(map(res => res.data));
  }

  setDefault(id: number): Observable<Currency> {
    return this.api.patch<{ message: string; data: Currency }>(`currencies/${id}/default`, {})
      .pipe(map(res => res.data));
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`currencies/${id}`);
  }

  getRates(): Observable<CurrencyRate[]> {
    return this.api.get<{ data: CurrencyRate[] } | CurrencyRate[]>('currency-rates').pipe(
      map(res => Array.isArray(res) ? res : (res as any).data)
    );
  }

  saveRate(body: { currency_id: number; rate: number; value_from_currency: number; value_to_currency: number; is_active?: boolean }): Observable<CurrencyRate> {
    return this.api.post<{ data: CurrencyRate }>('currency-rates', body).pipe(map(res => res.data ?? res as any));
  }

  deleteRate(id: number): Observable<void> {
    return this.api.delete<void>(`currency-rates/${id}`);
  }
}
