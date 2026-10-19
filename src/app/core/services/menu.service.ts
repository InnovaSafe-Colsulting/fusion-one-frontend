import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';
import { MenuItem } from '../models/menu.models';
import { Observable } from 'rxjs';
import { map, retry, catchError } from 'rxjs/operators';
import { of } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class MenuService {
  private api = inject(ApiService);

  getMenu(): Observable<MenuItem[]> {
    return this.api.get<MenuItem[]>('modules/menu').pipe(
      retry({ count: 3, delay: 1000 }),
      map(res => Array.isArray(res) ? res : []),
      catchError(() => of([]))
    );
  }
}
