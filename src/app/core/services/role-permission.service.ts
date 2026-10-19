import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { RolePermission } from '../models/role-permission.model';

@Injectable({ providedIn: 'root' })
export class RolePermissionService {
  private api = inject(ApiService);

  getRolePermissions(role_id?: number, module_id?: number): Observable<RolePermission[]> {
    const params: Record<string, number> = {};
    if (role_id  != null) params['role_id']   = role_id;
    if (module_id != null) params['module_id'] = module_id;
    return this.api.get<RolePermission[]>('role-permissions', params);
  }

  assign(body: { role_id: number; permission_id: number; module_id: number }): Observable<RolePermission> {
    return this.api.post<RolePermission>('role-permissions', body);
  }

  remove(id: number): Observable<void> {
    return this.api.delete<void>(`role-permissions/${id}`);
  }
}
