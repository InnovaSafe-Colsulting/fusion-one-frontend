import { Injectable, signal } from '@angular/core';
import { Branch } from '../models/branch.model';

@Injectable({ providedIn: 'root' })
export class BranchStateService {
  branches         = signal<Branch[]>([]);
  selectedBranchId = signal<number | null>(null);
}
