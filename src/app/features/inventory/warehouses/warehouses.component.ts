import { Component, inject, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, forkJoin } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { WarehouseService } from '../../../core/services/warehouse.service';
import { BranchService } from '../../../core/services/branch.service';
import { Branch } from '../../../core/models/branch.model';
import { Warehouse, WarehouseType } from '../../../core/models/warehouse.model';
import { toSlug } from '../../../core/helpers/slug.helper';

type Tab = 'warehouses' | 'types';

@Component({
  selector: 'app-warehouses',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule],
  templateUrl: './warehouses.component.html',
  styleUrl: './warehouses.component.scss',
})
export class WarehousesComponent implements OnInit, OnDestroy {
  private fb      = inject(FormBuilder);
  private service  = inject(WarehouseService);
  private branchService = inject(BranchService);

  activeTab = signal<Tab>('warehouses');
  branches  = signal<Branch[]>([]);

  // ── Warehouse Types ──
  warehouseTypes   = signal<WarehouseType[]>([]);
  typeLoading      = signal(true);
  showTypeModal    = signal(false);
  editingTypeId    = signal<number | null>(null);
  savingType       = signal(false);
  togglingTypeId   = signal<number | null>(null);
  toDeleteType     = signal<WarehouseType | null>(null);
  typeServerErrors = signal<Record<string, string[]>>({});
  typeFilterText   = signal('');

  typeForm = this.fb.group({
    name:        ['', [Validators.required, Validators.maxLength(100)]],
    slug:        ['', [Validators.required, Validators.maxLength(100)]],
    description: [''],
    is_system:   [false],
    is_active:   [true],
  });

  filteredTypes = computed(() => {
    const q = this.typeFilterText().toLowerCase();
    return q ? this.warehouseTypes().filter(t => t.name.toLowerCase().includes(q)) : this.warehouseTypes();
  });

  // ── Warehouses ──
  warehouses      = signal<Warehouse[]>([]);
  whLoading       = signal(true);
  showWhModal     = signal(false);
  editingWhId     = signal<number | null>(null);
  savingWh        = signal(false);
  togglingWhId    = signal<number | null>(null);
  toDeleteWh      = signal<Warehouse | null>(null);
  whServerErrors  = signal<Record<string, string[]>>({});
  whFilterText    = signal('');

  whForm = this.fb.group({
    branch_id:         [null as number | null, [Validators.required, Validators.min(1)]],
    name:              ['', [Validators.required, Validators.maxLength(100)]],
    code:              ['', [Validators.required, Validators.maxLength(20)]],
    warehouse_type_id: [null as number | null, Validators.required],
    is_active:         [true],
  });

  filteredWarehouses = computed(() => {
    const q = this.whFilterText().toLowerCase();
    return q
      ? this.warehouses().filter(w => w.name.toLowerCase().includes(q) || w.code.toLowerCase().includes(q))
      : this.warehouses();
  });

  toast = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  private toastTimer: any;
  private whSearch$   = new Subject<string>();
  private typeSearch$ = new Subject<string>();
  private sub = new Subscription();

  ngOnInit(): void {
    forkJoin({
      types:      this.service.getAllTypes(),
      warehouses: this.service.getAll(),
      branches:   this.branchService.getActiveBranches(),
    }).subscribe(({ types, warehouses, branches }) => {
      this.warehouseTypes.set(types);
      this.typeLoading.set(false);
      this.warehouses.set(warehouses);
      this.whLoading.set(false);
      this.branches.set(branches);
      if (branches.length > 0) this.whForm.patchValue({ branch_id: branches[0].id });
    });

    this.sub.add(this.whSearch$.pipe(debounceTime(300), distinctUntilChanged()).subscribe(v => this.whFilterText.set(v)));
    this.sub.add(this.typeSearch$.pipe(debounceTime(300), distinctUntilChanged()).subscribe(v => this.typeFilterText.set(v)));
  }

  ngOnDestroy(): void { this.sub.unsubscribe(); clearTimeout(this.toastTimer); }

  setTab(tab: Tab): void {
    if (tab === 'warehouses' && this.warehouseTypes().length === 0) return;
    this.activeTab.set(tab);
  }

  getTypeName(id: number): string {
    return this.warehouseTypes().find(t => t.id === id)?.name ?? `Tipo #${id}`;
  }

  // ── Warehouse Types CRUD ──
  onTypeNameInput(val: string): void {
    this.typeForm.patchValue({ name: val, slug: toSlug(val) });
  }

  openCreateType(): void {
    this.editingTypeId.set(null);
    this.typeServerErrors.set({});
    this.typeForm.reset({ name: '', slug: '', description: '', is_system: false, is_active: true });
    this.showTypeModal.set(true);
  }

  openEditType(t: WarehouseType): void {
    this.editingTypeId.set(t.id);
    this.typeServerErrors.set({});
    this.typeForm.patchValue({ name: t.name, slug: t.slug, description: t.description ?? '', is_system: t.is_system, is_active: t.is_active });
    this.showTypeModal.set(true);
  }

  closeTypeModal(): void { this.showTypeModal.set(false); }

  saveType(): void {
    if (this.typeForm.invalid) return;
    this.savingType.set(true);
    this.typeServerErrors.set({});
    const body = this.typeForm.getRawValue();
    const id   = this.editingTypeId();
    const req$ = id ? this.service.updateType(id, body as any) : this.service.createType(body as any);
    req$.subscribe({
      next: saved => {
        this.warehouseTypes.update(list => id ? list.map(x => x.id === id ? { ...x, ...saved } : x) : [...list, saved]);
        this.showTypeModal.set(false);
        this.savingType.set(false);
        this.showToast(id ? 'Tipo actualizado' : 'Tipo creado', 'success');
      },
      error: err => {
        if (err?.status === 422 && err?.error?.errors) this.typeServerErrors.set(err.error.errors);
        else this.showToast('Error al guardar', 'error');
        this.savingType.set(false);
      },
    });
  }

  typeFieldError(field: string): string | null {
    const e = this.typeServerErrors()[field];
    return e?.length ? e[0] : null;
  }

  toggleTypeStatus(t: WarehouseType): void {
    this.togglingTypeId.set(t.id);
    this.service.toggleTypeStatus(t.id).subscribe({
      next: updated => {
        this.warehouseTypes.update(list => list.map(x => x.id === t.id ? { ...x, is_active: updated?.is_active ?? !t.is_active } : x));
        this.togglingTypeId.set(null);
      },
      error: () => this.togglingTypeId.set(null),
    });
  }

  confirmDeleteType(t: WarehouseType): void { this.toDeleteType.set(t); }
  cancelDeleteType(): void                  { this.toDeleteType.set(null); }

  doDeleteType(): void {
    const t = this.toDeleteType();
    if (!t) return;
    this.service.deleteType(t.id).subscribe({
      next: () => {
        this.warehouseTypes.update(list => list.filter(x => x.id !== t.id));
        this.toDeleteType.set(null);
        this.showToast('Tipo eliminado', 'success');
      },
      error: () => { this.toDeleteType.set(null); this.showToast('Error al eliminar', 'error'); },
    });
  }

  // ── Warehouses CRUD ──
  openCreateWh(): void {
    this.editingWhId.set(null);
    this.whServerErrors.set({});
    this.whForm.reset({ branch_id: null, name: '', code: '', warehouse_type_id: null, is_active: true });
    this.showWhModal.set(true);
  }

  openEditWh(w: Warehouse): void {
    this.editingWhId.set(w.id);
    this.whServerErrors.set({});
    this.whForm.patchValue({ branch_id: w.branch_id, name: w.name, code: w.code, warehouse_type_id: w.warehouse_type_id, is_active: w.is_active });
    this.showWhModal.set(true);
  }

  closeWhModal(): void { this.showWhModal.set(false); }

  saveWh(): void {
    if (this.whForm.invalid) return;
    this.savingWh.set(true);
    this.whServerErrors.set({});
    const body = this.whForm.getRawValue();
    const id   = this.editingWhId();
    const req$ = id ? this.service.update(id, body as any) : this.service.create(body as any);
    req$.subscribe({
      next: saved => {
        this.warehouses.update(list => id ? list.map(x => x.id === id ? { ...x, ...saved } : x) : [...list, saved]);
        this.showWhModal.set(false);
        this.savingWh.set(false);
        this.showToast(id ? 'Bodega actualizada' : 'Bodega creada', 'success');
      },
      error: err => {
        if (err?.status === 422 && err?.error?.errors) this.whServerErrors.set(err.error.errors);
        else this.showToast('Error al guardar', 'error');
        this.savingWh.set(false);
      },
    });
  }

  whFieldError(field: string): string | null {
    const e = this.whServerErrors()[field];
    return e?.length ? e[0] : null;
  }

  toggleWhStatus(w: Warehouse): void {
    this.togglingWhId.set(w.id);
    this.service.toggleStatus(w.id).subscribe({
      next: updated => {
        this.warehouses.update(list => list.map(x => x.id === w.id ? { ...x, is_active: updated?.is_active ?? !w.is_active } : x));
        this.togglingWhId.set(null);
      },
      error: () => this.togglingWhId.set(null),
    });
  }

  confirmDeleteWh(w: Warehouse): void { this.toDeleteWh.set(w); }
  cancelDeleteWh(): void              { this.toDeleteWh.set(null); }

  doDeleteWh(): void {
    const w = this.toDeleteWh();
    if (!w) return;
    this.service.delete(w.id).subscribe({
      next: () => {
        this.warehouses.update(list => list.filter(x => x.id !== w.id));
        this.toDeleteWh.set(null);
        this.showToast('Bodega eliminada', 'success');
      },
      error: () => { this.toDeleteWh.set(null); this.showToast('Error al eliminar', 'error'); },
    });
  }

  onWhSearch(val: string): void   { this.whSearch$.next(val); }
  onTypeSearch(val: string): void { this.typeSearch$.next(val); }

  showToast(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 5000);
  }

  closeToast(): void { clearTimeout(this.toastTimer); this.toast.set(null); }
}
