import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { DecimalPipe, DatePipe } from '@angular/common';
import { forkJoin } from 'rxjs';
import { LotService } from '../../../core/services/lot.service';
import { WarehouseService } from '../../../core/services/warehouse.service';
import { ProductService, ActiveProduct } from '../../../core/services/product.service';
import { InventoryService } from '../../../core/services/inventory.service';
import { InventoryLot, ExpirationFlag } from '../../../core/models/lot.model';
import { Warehouse } from '../../../core/models/warehouse.model';

@Component({
  selector: 'app-expirations',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, DecimalPipe, DatePipe],
  templateUrl: './expirations.component.html',
  styleUrl: './expirations.component.scss',
})
export class ExpirationsComponent implements OnInit {
  private fb          = inject(FormBuilder);
  private lotService  = inject(LotService);
  private whService   = inject(WarehouseService);
  private prodService = inject(ProductService);
  private invService  = inject(InventoryService);

  maxQuantity = signal<number | null>(null);

  lots       = signal<InventoryLot[]>([]);
  warehouses = signal<Warehouse[]>([]);
  products   = signal<ActiveProduct[]>([]);
  loading    = signal(true);

  // Filters
  filterWarehouse = signal<number | null>(null);
  filterProduct   = signal<number | null>(null);
  filterFlag      = signal<string>('');
  filterText      = signal('');

  // Modal
  showModal    = signal(false);
  saving       = signal(false);
  editingId    = signal<number | null>(null);
  serverErrors = signal<Record<string, string[]>>({});

  // Delete
  toDelete = signal<InventoryLot | null>(null);

  toast = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  private toastTimer: any;

  form = this.fb.group({
    warehouse_id:    [null as number | null, Validators.required],
    product_id:      [null as number | null, Validators.required],
    lot_number:      ['', [Validators.required, Validators.maxLength(100)]],
    quantity:        [null as number | null, [Validators.required, Validators.min(0)]],
    expiration_date: [null as string | null],
    unit_cost:       [null as number | null, Validators.min(0)],
  });

  readonly flagOptions = [
    { value: '',             label: 'Todos'           },
    { value: 'expired',      label: 'Vencidos'        },
    { value: 'expires_30',   label: 'Vence ≤ 30 días' },
    { value: 'expires_60',   label: 'Vence ≤ 60 días' },
    { value: 'expires_90',   label: 'Vence ≤ 90 días' },
    { value: 'ok',           label: 'Vigentes'        },
    { value: 'no_expiration',label: 'Sin fecha'       },
  ];

  filteredLots = computed(() => {
    let list = this.lots();
    const wid  = this.filterWarehouse();
    const pid  = this.filterProduct();
    const flag = this.filterFlag();
    const q    = this.filterText().toLowerCase();

    if (wid)  list = list.filter(l => l.warehouse_id === wid);
    if (pid)  list = list.filter(l => l.product_id === pid);
    if (flag) list = list.filter(l => l.expiration_flag === flag);
    if (q)    list = list.filter(l =>
      (l.product_name ?? '').toLowerCase().includes(q) ||
      l.lot_number.toLowerCase().includes(q) ||
      (l.sku ?? '').toLowerCase().includes(q)
    );

    return [...list].sort((a, b) => {
      if (!a.expiration_date) return 1;
      if (!b.expiration_date) return -1;
      return a.expiration_date.localeCompare(b.expiration_date);
    });
  });

  ngOnInit(): void {
    forkJoin({
      lots:       this.lotService.getAll(),
      warehouses: this.whService.getActive(),
      products:   this.prodService.getActive(),
    }).subscribe(({ lots, warehouses, products }) => {
      this.lots.set(lots);
      this.warehouses.set(warehouses);
      this.products.set(products);
      this.loading.set(false);
    });
  }

  getWarehouseName(id: number): string {
    return this.warehouses().find(w => w.id === id)?.name ?? `Bodega #${id}`;
  }

  getProductName(id: number): string {
    return this.products().find(p => p.id === id)?.name ?? `Producto #${id}`;
  }

  flagBadge(flag?: ExpirationFlag): { label: string; cls: string } {
    const map: Record<string, { label: string; cls: string }> = {
      expired:       { label: '🔴 Vencido',      cls: 'flag--expired'    },
      expires_30:    { label: '🟡 ≤ 30 días',    cls: 'flag--expires-30' },
      expires_60:    { label: '🟠 ≤ 60 días',    cls: 'flag--expires-60' },
      expires_90:    { label: '🔵 ≤ 90 días',    cls: 'flag--expires-90' },
      ok:            { label: '🟢 Vigente',       cls: 'flag--ok'         },
      no_expiration: { label: '⚪ Sin fecha',     cls: 'flag--none'       },
    };
    return map[flag ?? 'no_expiration'] ?? { label: '—', cls: '' };
  }

  formatCurrency(val: string | number): string {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(+val || 0);
  }

  onProductOrWarehouseChange(): void {
    const pid = this.form.get('product_id')?.value;
    const wid = this.form.get('warehouse_id')?.value;
    if (!pid || !wid) return;
    this.invService.getByProductAndWarehouse(+pid, +wid).subscribe(inv => {
      if (inv) {
        this.maxQuantity.set(+inv.quantity);
        this.form.patchValue({ unit_cost: +inv.average_cost });
      } else {
        this.maxQuantity.set(null);
      }
    });
  }

  // ── Modal ──
  openCreate(): void {
    this.editingId.set(null);
    this.serverErrors.set({});
    this.maxQuantity.set(null);
    this.form.reset({ warehouse_id: null, product_id: null, lot_number: '', quantity: null, expiration_date: null, unit_cost: null });
    this.showModal.set(true);
  }

  openEdit(lot: InventoryLot): void {
    this.editingId.set(lot.id);
    this.serverErrors.set({});
    this.maxQuantity.set(null);
    this.form.patchValue({
      warehouse_id:    lot.warehouse_id,
      product_id:      lot.product_id,
      lot_number:      lot.lot_number,
      quantity:        +lot.quantity,
      expiration_date: lot.expiration_date ?? null,
      unit_cost:       lot.unit_cost != null ? +lot.unit_cost : null,
    });
    this.showModal.set(true);
  }

  closeModal(): void { this.showModal.set(false); }

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.serverErrors.set({});
    const raw = this.form.getRawValue();
    const max = this.maxQuantity();
    if (max !== null && +(raw.quantity ?? 0) > max) {
      this.showToast(`No puedes poner más cantidades de las existentes (máx: ${max})`, 'error');
      this.saving.set(false);
      return;
    }
    const body: Partial<InventoryLot> = {
      warehouse_id:    raw.warehouse_id!,
      product_id:      raw.product_id!,
      lot_number:      raw.lot_number!,
      quantity:        raw.quantity!,
      expiration_date: raw.expiration_date || undefined,
      unit_cost:       raw.unit_cost != null ? raw.unit_cost : undefined,
    };
    const id  = this.editingId();
    const req$ = id ? this.lotService.update(id, body) : this.lotService.create(body);
    req$.subscribe({
      next: () => {
        this.lotService.getAll().subscribe(list => this.lots.set(list));
        this.showModal.set(false);
        this.saving.set(false);
        this.showToast(id ? 'Lote actualizado' : 'Lote creado', 'success');
      },
      error: (err: any) => {
        if (err?.status === 422 && err?.error?.errors) this.serverErrors.set(err.error.errors);
        else this.showToast(err?.error?.message ?? 'Error al guardar', 'error');
        this.saving.set(false);
      },
    });
  }

  fieldError(field: string): string | null {
    const ctrl = this.form.get(field);
    if (ctrl?.invalid && ctrl?.touched) {
      if (ctrl.errors?.['required'])   return 'Este campo es requerido';
      if (ctrl.errors?.['min'])        return 'El valor mínimo es 0';
      if (ctrl.errors?.['maxlength'])  return 'Máximo 100 caracteres';
    }
    const e = this.serverErrors()[field];
    return e?.length ? e[0] : null;
  }

  // ── Delete ──
  confirmDelete(lot: InventoryLot): void { this.toDelete.set(lot); }
  cancelDelete(): void                   { this.toDelete.set(null); }

  doDelete(): void {
    const lot = this.toDelete();
    if (!lot) return;
    this.lotService.delete(lot.id).subscribe({
      next: () => {
        this.lots.update(list => list.filter(l => l.id !== lot.id));
        this.toDelete.set(null);
        this.showToast('Lote eliminado', 'success');
      },
      error: (err: any) => {
        this.toDelete.set(null);
        this.showToast(err?.error?.message ?? 'Error al eliminar', 'error');
      },
    });
  }

  showToast(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 5000);
  }

  closeToast(): void { clearTimeout(this.toastTimer); this.toast.set(null); }
}
