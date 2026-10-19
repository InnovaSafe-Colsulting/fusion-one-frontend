import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { Module } from '../models/module.model';

@Injectable({ providedIn: 'root' })
export class ModuleService {
  private api = inject(ApiService);

  getRootModules(): Observable<Module[]> { return this.api.get<Module[]>('modules/root'); }
}
