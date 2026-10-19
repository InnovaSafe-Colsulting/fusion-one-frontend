import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class TenantService {
  private tenantId: string | null = null;

  setTenantId(id: string | number): void {
    this.tenantId = String(id);
    localStorage.setItem('tenantId', String(id));
  }

  getTenantId(): string | null {
    return this.tenantId ?? localStorage.getItem('tenantId');
  }

  clear(): void {
    this.tenantId = null;
    localStorage.removeItem('tenantId');
  }
}
