import {
  Component, inject, signal, computed, DestroyRef, OnInit
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { interval, switchMap, forkJoin } from 'rxjs';
import { TableCountPipe } from './table-count.pipe';
import {
  TablesService, RestaurantTable, TableStatusDetail,
  ActiveOrder, TableAlert, TableStatus
} from './tables.service';
import { ProductService, ActiveProduct } from '../../../core/services/product.service';

type ModalMode = 'create' | 'edit' | 'open-order' | 'transfer' | 'merge' | 'active-order';

@Component({
  selector: 'app-tables',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, TableCountPipe],
  templateUrl: './tables.component.html',
  styleUrl: './tables.component.scss',
})
export class TablesComponent implements OnInit {
  private svc         = inject(TablesService);
  private prodSvc     = inject(ProductService);
  private fb          = inject(FormBuilder);
  private destroyRef  = inject(DestroyRef);

  tables       = signal<RestaurantTable[]>([]);
  statuses     = signal<Record<number, TableStatusDetail>>({});
  loading      = signal(true);
  filterArea   = signal<string>('');
  modalMode    = signal<ModalMode | null>(null);
  activeTable  = signal<RestaurantTable | null>(null);
  activeOrder  = signal<ActiveOrder | null>(null);
  saving       = signal(false);
  toDelete     = signal<RestaurantTable | null>(null);
  serverErrors = signal<Record<string, string[]>>({});
  toast        = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  private toastTimer: any;

  // Add item
  products        = signal<ActiveProduct[]>([]);
  showAddItem     = signal(false);
  selectedProduct = signal<ActiveProduct | null>(null);
  itemQuantity    = signal(1);
  itemNotes       = signal('');
  addingItem      = signal(false);

  areas = computed(() => {
    const all = this.tables().map(t => t.area).filter(Boolean) as string[];
    return [...new Set(all)].sort();
  });

  filteredTables = computed(() => {
    const area = this.filterArea();
    return area ? this.tables().filter(t => t.area === area) : this.tables();
  });

  tableForm = this.fb.group({
    name:     ['', [Validators.required, Validators.maxLength(50)]],
    area:     [''],
    capacity: [2, [Validators.required, Validators.min(1)]],
    status:   ['available' as TableStatus],
  });

  guestsForm = this.fb.group({
    guests: [1, [Validators.required, Validators.min(1)]],
  });

  targetTableId = signal<number | null>(null);
  sourceTableId = signal<number | null>(null);

  readonly statusOptions: { value: TableStatus; label: string }[] = [
    { value: 'available',   label: 'Disponible'   },
    { value: 'occupied',    label: 'Ocupada'       },
    { value: 'reserved',    label: 'Reservada'     },
    { value: 'maintenance', label: 'Mantenimiento' },
  ];

  ngOnInit(): void {
    this.loadAll();
    this.prodSvc.getActive().subscribe(p => this.products.set(p));
    interval(30000)
      .pipe(
        switchMap(() => this.svc.getAll(this.filterArea() || undefined)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(tables => {
        this.tables.set(tables);
        this.refreshStatuses(tables);
      });
  }

  loadAll(): void {
    this.loading.set(true);
    this.svc.getAll(this.filterArea() || undefined).subscribe({
      next: tables => {
        this.tables.set(tables);
        this.loading.set(false);
        this.refreshStatuses(tables);
      },
      error: () => this.loading.set(false),
    });
  }

  private refreshStatuses(tables: RestaurantTable[]): void {
    const occupied = tables.filter(t => t.status === 'occupied');
    if (!occupied.length) return;
    forkJoin(
      Object.fromEntries(occupied.map(t => [t.id, this.svc.getStatus(t.id)]))
    ).subscribe(map => this.statuses.set(map as Record<number, TableStatusDetail>));
  }

  onAreaChange(): void { this.loadAll(); }

  statusOf(id: number): TableStatusDetail | null {
    return this.statuses()[id] ?? null;
  }

  statusBadge(status: TableStatus): { label: string; cls: string } {
    const map: Record<TableStatus, { label: string; cls: string }> = {
      available:   { label: 'Disponible',   cls: 'status--available'   },
      occupied:    { label: 'Ocupada',       cls: 'status--occupied'    },
      reserved:    { label: 'Reservada',     cls: 'status--reserved'    },
      maintenance: { label: 'Mantenimiento', cls: 'status--maintenance' },
    };
    return map[status];
  }

  alertIcon(type: TableAlert['type']): string {
    return type === 'PENDING_INVOICE' ? '💳' : '⏰';
  }

  formatCurrency(val: number | null): string {
    if (val === null) return '—';
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(val);
  }

  formatElapsed(min: number | null): string {
    if (min === null) return '—';
    if (min < 60) return `${min} min`;
    return `${Math.floor(min / 60)}h ${min % 60}m`;
  }

  // ── CRUD Modal ──
  openCreate(): void {
    this.activeTable.set(null);
    this.serverErrors.set({});
    this.tableForm.reset({ name: '', area: '', capacity: 2, status: 'available' });
    this.modalMode.set('create');
  }

  openEdit(table: RestaurantTable): void {
    this.activeTable.set(table);
    this.serverErrors.set({});
    this.tableForm.patchValue({ name: table.name, area: table.area ?? '', capacity: table.capacity, status: table.status });
    this.modalMode.set('edit');
  }

  saveTable(): void {
    if (this.tableForm.invalid) return;
    this.saving.set(true);
    this.serverErrors.set({});
    const raw = this.tableForm.getRawValue();
    const body: Partial<RestaurantTable> = {
      name:     raw.name!,
      area:     raw.area || undefined,
      capacity: raw.capacity!,
      status:   raw.status as TableStatus,
    };
    const id = this.activeTable()?.id;
    const req$ = id ? this.svc.update(id, body) : this.svc.create(body);
    req$.subscribe({
      next: () => {
        this.loadAll();
        this.modalMode.set(null);
        this.saving.set(false);
        this.showToast(id ? 'Mesa actualizada' : 'Mesa creada', 'success');
      },
      error: (err: any) => {
        if (err?.status === 422 && err?.error?.errors) this.serverErrors.set(err.error.errors);
        else this.showToast(err?.error?.message ?? 'Error al guardar', 'error');
        this.saving.set(false);
      },
    });
  }

  fieldError(field: string): string | null {
    const ctrl = this.tableForm.get(field);
    if (ctrl?.invalid && ctrl?.touched) {
      if (ctrl.errors?.['required'])  return 'Este campo es requerido';
      if (ctrl.errors?.['min'])       return 'Valor mínimo: 1';
      if (ctrl.errors?.['maxlength']) return 'Máximo 50 caracteres';
    }
    const e = this.serverErrors()[field];
    return e?.length ? e[0] : null;
  }

  // ── Open Order ──
  openOrderModal(table: RestaurantTable): void {
    this.activeTable.set(table);
    this.guestsForm.reset({ guests: 1 });
    this.modalMode.set('open-order');
  }

  confirmOpenOrder(): void {
    if (this.guestsForm.invalid) return;
    const table = this.activeTable();
    if (!table) return;
    this.saving.set(true);
    this.svc.openOrder(table.id, this.guestsForm.value.guests!).subscribe({
      next: () => {
        this.loadAll();
        this.modalMode.set(null);
        this.saving.set(false);
        this.showToast('Orden abierta', 'success');
      },
      error: (err: any) => {
        this.showToast(err?.error?.message ?? 'Error al abrir orden', 'error');
        this.saving.set(false);
      },
    });
  }

  // ── Active Order ──
  viewOrder(table: RestaurantTable): void {
    this.activeTable.set(table);
    this.activeOrder.set(null);
    this.showAddItem.set(false);
    this.resetItemForm();
    this.modalMode.set('active-order');
    this.loadActiveOrder(table.id);
  }

  private loadActiveOrder(tableId: number): void {
    this.svc.getActiveOrder(tableId).subscribe({
      next: order => this.activeOrder.set(order),
      error: () => this.showToast('No se pudo cargar la orden', 'error'),
    });
  }

  getProductName(id: number): string {
    return this.products().find(p => p.id === id)?.name ?? `Producto #${id}`;
  }

  // ── Add item ──
  onProductSelect(id: string): void {
    const prod = this.products().find(p => p.id === +id) ?? null;
    this.selectedProduct.set(prod);
  }

  resetItemForm(): void {
    this.selectedProduct.set(null);
    this.itemQuantity.set(1);
    this.itemNotes.set('');
  }

  addItem(): void {
    const order = this.activeOrder();
    const prod  = this.selectedProduct();
    if (!order?.id || !prod) return;
    this.addingItem.set(true);
    this.svc.addItem(order.id, {
      product_id: prod.id,
      quantity:   this.itemQuantity(),
      notes:      this.itemNotes() || undefined,
    }).subscribe({
      next: () => {
        this.showAddItem.set(false);
        this.resetItemForm();
        this.addingItem.set(false);
        this.loadActiveOrder(this.activeTable()!.id);
      },
      error: (err: any) => {
        this.showToast(err?.error?.message ?? 'Error al agregar producto', 'error');
        this.addingItem.set(false);
      },
    });
  }

  closeOrder(): void {
    const table = this.activeTable();
    if (!table) return;
    this.saving.set(true);
    this.svc.close(table.id).subscribe({
      next: () => {
        this.loadAll();
        this.modalMode.set(null);
        this.saving.set(false);
        this.showToast('Orden cerrada — factura pendiente generada', 'success');
      },
      error: (err: any) => {
        this.showToast(err?.error?.message ?? 'Error al cerrar', 'error');
        this.saving.set(false);
      },
    });
  }

  // ── Transfer ──
  openTransfer(table: RestaurantTable): void {
    this.activeTable.set(table);
    this.targetTableId.set(null);
    this.modalMode.set('transfer');
  }

  confirmTransfer(): void {
    const table  = this.activeTable();
    const target = this.targetTableId();
    if (!table || !target) return;
    this.saving.set(true);
    this.svc.transfer(table.id, target).subscribe({
      next: () => {
        this.loadAll();
        this.modalMode.set(null);
        this.saving.set(false);
        this.showToast('Mesa transferida', 'success');
      },
      error: (err: any) => {
        this.showToast(err?.error?.message ?? 'Error al transferir', 'error');
        this.saving.set(false);
      },
    });
  }

  // ── Merge ──
  openMerge(table: RestaurantTable): void {
    this.activeTable.set(table);
    this.sourceTableId.set(null);
    this.modalMode.set('merge');
  }

  confirmMerge(): void {
    const table  = this.activeTable();
    const source = this.sourceTableId();
    if (!table || !source) return;
    this.saving.set(true);
    this.svc.merge(table.id, source).subscribe({
      next: () => {
        this.loadAll();
        this.modalMode.set(null);
        this.saving.set(false);
        this.showToast('Mesas unidas', 'success');
      },
      error: (err: any) => {
        this.showToast(err?.error?.message ?? 'Error al unir mesas', 'error');
        this.saving.set(false);
      },
    });
  }

  // ── Delete ──
  confirmDelete(table: RestaurantTable): void { this.toDelete.set(table); }
  cancelDelete(): void                        { this.toDelete.set(null); }

  doDelete(): void {
    const table = this.toDelete();
    if (!table) return;
    this.svc.delete(table.id).subscribe({
      next: () => {
        this.tables.update(list => list.filter(t => t.id !== table.id));
        this.toDelete.set(null);
        this.showToast('Mesa eliminada', 'success');
      },
      error: (err: any) => {
        this.toDelete.set(null);
        this.showToast(err?.error?.message ?? 'Error al eliminar', 'error');
      },
    });
  }

  closeModal(): void { this.modalMode.set(null); }

  showToast(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 5000);
  }

  closeToast(): void { clearTimeout(this.toastTimer); this.toast.set(null); }

  availableTargets = computed(() =>
    this.tables().filter(t => t.id !== this.activeTable()?.id && t.status === 'available')
  );

  occupiedOthers = computed(() =>
    this.tables().filter(t =>
      t.id !== this.activeTable()?.id &&
      t.status === 'occupied' &&
      t.area === this.activeTable()?.area
    )
  );
}
