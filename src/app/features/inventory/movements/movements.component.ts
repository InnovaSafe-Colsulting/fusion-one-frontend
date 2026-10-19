import { Component, inject, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { Subject, Subscription, forkJoin, interval } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { InventoryService } from '../../../core/services/inventory.service';
import { WarehouseService } from '../../../core/services/warehouse.service';
import { ProductService, ActiveProduct } from '../../../core/services/product.service';
import { AuthService } from '../../../core/auth/auth.service';
import { Inventory, InventoryMovement } from '../../../core/models/inventory.model';
import { Warehouse } from '../../../core/models/warehouse.model';

const RESERVE_HOURS = 24;

@Component({
  selector: 'app-movements',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, DecimalPipe],
  templateUrl: './movements.component.html',
  styleUrl: './movements.component.scss',
})
export class MovementsComponent implements OnInit, OnDestroy {
  private fb          = inject(FormBuilder);
  private invService  = inject(InventoryService);
  private whService   = inject(WarehouseService);
  private prodService = inject(ProductService);
  private authService = inject(AuthService);

  // ── Data ──
  inventory  = signal<Inventory[]>([]);
  warehouses = signal<Warehouse[]>([]);
  products   = signal<ActiveProduct[]>([]);
  totalCost  = signal<number>(0);
  loading    = signal(true);
  now        = signal<number>(Date.now());

  // ── Inventory CRUD ──
  showInvModal    = signal(false);
  editingInvId    = signal<number | null>(null);
  savingInv       = signal(false);
  toDeleteInv     = signal<Inventory | null>(null);
  invServerErrors = signal<Record<string, string[]>>({});
  filterText      = signal('');

  invForm = this.fb.group({
    warehouse_id: [null as number | null, Validators.required],
    product_id:   [null as number | null, Validators.required],
    quantity:     [0, [Validators.required, Validators.min(0)]],
    average_cost: [0, Validators.min(0)],
    min_stock:    [0, Validators.min(0)],
  });

  filteredInventory = computed(() => {
    const q = this.filterText().toLowerCase();
    if (!q) return this.inventory();
    return this.inventory().filter(i => {
      const wName = this.getWarehouseName(i.warehouse_id).toLowerCase();
      const pName = this.getProductName(i.product_id).toLowerCase();
      return wName.includes(q) || pName.includes(q);
    });
  });

  canAdd = computed(() => this.warehouses().length > 0 && this.products().length > 0);

  // ── Reserve modal ──
  showReserveModal    = signal(false);
  reservingInv        = signal(false);
  reserveTarget       = signal<Inventory | null>(null);
  reserveServerErrors = signal<Record<string, string[]>>({});

  reserveForm = this.fb.group({
    quantity:          [{ value: 0, disabled: true }],
    reserved_quantity: [0, [Validators.required, Validators.min(0)]],
  });

  // ── Accept reserve ──
  acceptingReserveId = signal<number | null>(null);

  // ── Movement modal ──
  showMovModal       = signal(false);
  savingMov          = signal(false);
  movServerErrors    = signal<Record<string, string[]>>({});
  currentUserId      = signal<number | null>(null);
  currentUserName    = signal<string>('');
  selectedMovProduct = signal<Inventory | null>(null);

  readonly movTypeOptions = [
    { value: 'in',         label: 'Entrada'       },
    { value: 'out',        label: 'Salida'        },
    { value: 'adjustment', label: 'Ajuste'        },
    { value: 'transfer',   label: 'Transferencia' },
  ];

  readonly refTypeOptions = [
    { value: 'purchase_order', label: 'Orden de compra' },
    { value: 'invoice',        label: 'Factura'         },
    { value: 'transfer',       label: 'Transferencia'   },
    { value: 'adjustment',     label: 'Ajuste'          },
  ];

  movForm = this.fb.group({
    type:           ['in', Validators.required],
    warehouse_id:   [null as number | null, Validators.required],
    product_id:     [null as number | null, Validators.required],
    user_id:        [null as number | null],
    quantity:       [null as number | null, [Validators.required, Validators.min(0.0001)]],
    unit_cost:      [null as number | null, Validators.min(0)],
    reference_type: ['invoice'],
    reference_id:   [null as number | null],
    notes:          [''],
  });

  toast = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  private toastTimer: any;
  private search$ = new Subject<string>();
  private sub = new Subscription();

  ngOnInit(): void {
    this.decodeUser();
    this.whService.getActive().subscribe(w => this.warehouses.set(w));
    forkJoin({
      inventory: this.invService.getAll(),
      products:  this.prodService.getActive(),
      total:     this.invService.getTotalAverageCost(),
    }).subscribe(({ inventory, products, total }) => {
      this.inventory.set(inventory);
      this.products.set(products);
      this.totalCost.set(total);
      this.loading.set(false);
    });

    // Update clock every minute + check expirations
    this.sub.add(
      interval(60_000).subscribe(() => {
        this.now.set(Date.now());
        this.checkExpiredReserves();
      })
    );

    this.sub.add(this.search$.pipe(debounceTime(300), distinctUntilChanged()).subscribe(v => this.filterText.set(v)));
  }

  ngOnDestroy(): void { this.sub.unsubscribe(); clearTimeout(this.toastTimer); }

  private decodeUser(): void {
    const token = this.authService.getToken();
    if (!token) return;
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      this.currentUserId.set(payload.sub ?? payload.id ?? null);
      this.currentUserName.set(payload.name ?? payload.email ?? 'Usuario');
    } catch { /* ignore */ }
  }

  // ── Helpers ──
  getWarehouseName(id: number): string {
    return this.warehouses().find(w => w.id === id)?.name ?? `Bodega #${id}`;
  }

  getProductName(id: number): string {
    return this.products().find(p => p.id === id)?.name ?? `Producto #${id}`;
  }

  getProductCost(id: number): number {
    const inv = this.inventory().find(i => i.product_id === id);
    return inv ? +inv.average_cost : 0;
  }

  formatCurrency(val: string | number): string {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(+val || 0);
  }

  onSearch(val: string): void { this.search$.next(val); }

  // Returns remaining ms for a reserve, negative if expired
  reserveRemainingMs(inv: Inventory): number {
    if (+inv.reserved_quantity === 0) return 0;
    if (!inv.reserved_at) return 1; // treat as active but unknown time
    const expiresAt = new Date(inv.reserved_at).getTime() + RESERVE_HOURS * 3_600_000;
    return expiresAt - this.now();
  }

  reserveTimeLabel(inv: Inventory): string {
    if (!inv.reserved_at) return 'Activa';
    const ms = this.reserveRemainingMs(inv);
    if (ms <= 0) return 'Expirada';
    const h = Math.floor(ms / 3_600_000);
    const m = Math.floor((ms % 3_600_000) / 60_000);
    return `${h}h ${m}m`;
  }

  hasActiveReserve(inv: Inventory): boolean {
    return +inv.reserved_quantity > 0;
  }

  // ── Expiry check ──
  private checkExpiredReserves(): void {
    this.inventory().forEach(inv => {
      if (this.hasActiveReserve(inv) && this.reserveRemainingMs(inv) <= 0) {
        this.cancelExpiredReserve(inv);
      }
    });
  }

  private cancelExpiredReserve(inv: Inventory): void {
    const qty = +inv.reserved_quantity;
    forkJoin([
      this.invService.patchQuantities(inv.id, { quantity: +inv.quantity + qty, reserved_quantity: 0, reserved_at: null }),
      this.invService.createMovement({
        warehouse_id:   inv.warehouse_id,
        product_id:     inv.product_id,
        user_id:        this.currentUserId()!,
        type:           'transfer',
        quantity:       qty,
        notes:          `Se anula movimiento de reserva de inventario para este producto`,
      }),
    ]).subscribe(() => {
      this.invService.getAll().subscribe(list => this.inventory.set(list));
      this.refreshTotal();
    });
  }

  // ── Inventory CRUD ──
  openCreateInv(): void {
    this.editingInvId.set(null);
    this.invServerErrors.set({});
    this.invForm.reset({ warehouse_id: null, product_id: null, quantity: 0, average_cost: 0, min_stock: 0 });
    this.showInvModal.set(true);
  }

  openEditInv(inv: Inventory): void {
    this.editingInvId.set(inv.id);
    this.invServerErrors.set({});
    this.invForm.patchValue({
      warehouse_id: inv.warehouse_id,
      product_id:   inv.product_id,
      quantity:     +inv.quantity,
      average_cost: +inv.average_cost,
      min_stock:    inv.min_stock ? +inv.min_stock : 0,
    });
    this.showInvModal.set(true);
  }

  closeInvModal(): void { this.showInvModal.set(false); }

  saveInv(): void {
    if (this.invForm.invalid) return;
    this.savingInv.set(true);
    this.invServerErrors.set({});
    const raw  = this.invForm.getRawValue();
    const body = { warehouse_id: raw.warehouse_id!, product_id: raw.product_id!, quantity: +raw.quantity!, average_cost: +raw.average_cost!, min_stock: +raw.min_stock! };
    const id   = this.editingInvId();
    const req$ = id ? this.invService.update(id, body) : this.invService.create(body);
    req$.subscribe({
      next: () => {
        this.invService.getAll().subscribe(list => this.inventory.set(list));
        this.refreshTotal();
        this.showInvModal.set(false);
        this.savingInv.set(false);
        this.showToast(id ? 'Registro actualizado' : 'Registro creado', 'success');
      },
      error: err => {
        if (err?.status === 422 && err?.error?.errors) this.invServerErrors.set(err.error.errors);
        else this.showToast('Error al guardar', 'error');
        this.savingInv.set(false);
      },
    });
  }

  invFieldError(field: string): string | null {
    const ctrl = this.invForm.get(field);
    if (ctrl?.invalid && ctrl?.touched) {
      if (ctrl.errors?.['required']) return 'Este campo es requerido';
      if (ctrl.errors?.['min'])      return 'El valor mínimo es 0';
    }
    const e = this.invServerErrors()[field];
    return e?.length ? e[0] : null;
  }

  confirmDeleteInv(inv: Inventory): void { this.toDeleteInv.set(inv); }
  cancelDeleteInv(): void               { this.toDeleteInv.set(null); }

  doDeleteInv(): void {
    const inv = this.toDeleteInv();
    if (!inv) return;
    this.invService.delete(inv.id).subscribe({
      next: () => {
        this.inventory.update(list => list.filter(x => x.id !== inv.id));
        this.refreshTotal();
        this.toDeleteInv.set(null);
        this.showToast('Registro eliminado', 'success');
      },
      error: (err: any) => { this.toDeleteInv.set(null); this.showToast(err?.error?.message ?? 'Error al eliminar', 'error'); },
    });
  }

  private refreshTotal(): void {
    this.invService.getTotalAverageCost().subscribe(t => this.totalCost.set(t));
  }

  // ── Reserve ──
  openReserveModal(inv: Inventory): void {
    this.reserveTarget.set(inv);
    this.reserveServerErrors.set({});
    this.reserveForm.patchValue({ quantity: +inv.quantity, reserved_quantity: +inv.reserved_quantity });
    this.showReserveModal.set(true);
  }

  closeReserveModal(): void { this.showReserveModal.set(false); }

  saveReserve(): void {
    if (this.reserveForm.invalid) return;
    const inv = this.reserveTarget();
    if (!inv) return;
    this.reservingInv.set(true);
    this.reserveServerErrors.set({});
    const reserved = +this.reserveForm.get('reserved_quantity')!.value!;
    forkJoin([
      this.invService.patchQuantities(inv.id, { reserved_quantity: reserved, reserved_at: new Date().toISOString() }),
      this.invService.createMovement({
        warehouse_id: inv.warehouse_id,
        product_id:   inv.product_id,
        user_id:      this.currentUserId()!,
        type:         'transfer',
        quantity:     reserved,
        notes:        'Reserva de inventario',
      }),
    ]).subscribe({
      next: () => {
        this.invService.getAll().subscribe(list => this.inventory.set(list));
        this.showReserveModal.set(false);
        this.reservingInv.set(false);
        this.showToast('Reserva registrada', 'success');
      },
      error: err => {
        if (err?.status === 422 && err?.error?.errors) this.reserveServerErrors.set(err.error.errors);
        else this.showToast('Error al reservar', 'error');
        this.reservingInv.set(false);
      },
    });
  }

  reserveAvailable(): number {
    const raw = this.reserveForm.getRawValue();
    return +(raw.quantity ?? 0) - +(raw.reserved_quantity ?? 0);
  }

  reserveFieldError(field: string): string | null {
    const ctrl = this.reserveForm.get(field);
    if (ctrl?.invalid && ctrl?.touched) {
      if (ctrl.errors?.['required']) return 'Este campo es requerido';
      if (ctrl.errors?.['min'])      return 'El valor mínimo es 0';
    }
    const e = this.reserveServerErrors()[field];
    return e?.length ? e[0] : null;
  }

  // ── Accept reserve ──
  acceptReserve(inv: Inventory): void {
    this.acceptingReserveId.set(inv.id);
    const qty = +inv.reserved_quantity;
    forkJoin([
      this.invService.patchQuantities(inv.id, { quantity: +inv.quantity - qty, reserved_quantity: 0, reserved_at: null }),
      this.invService.createMovement({
        warehouse_id: inv.warehouse_id,
        product_id:   inv.product_id,
        user_id:      this.currentUserId()!,
        type:         'out',
        quantity:     qty,
        notes:        `Reserva aceptada - ${this.getProductName(inv.product_id)}`,
      }),
    ]).subscribe({
      next: () => {
        this.invService.getAll().subscribe(list => this.inventory.set(list));
        this.refreshTotal();
        this.acceptingReserveId.set(null);
        this.showToast('Reserva aceptada', 'success');
      },
      error: () => {
        this.acceptingReserveId.set(null);
        this.showToast('Error al aceptar reserva', 'error');
      },
    });
  }

  // ── Movement modal ──
  openMovModal(inv?: Inventory): void {
    this.movServerErrors.set({});
    this.movForm.reset({
      type:           'in',
      warehouse_id:   inv?.warehouse_id ?? null,
      product_id:     inv?.product_id   ?? null,
      user_id:        this.currentUserId(),
      quantity:       null,
      unit_cost:      inv ? +inv.average_cost : null,
      reference_type: 'invoice',
      reference_id:   null,
      notes:          '',
    });
    this.selectedMovProduct.set(inv ?? null);
    this.showMovModal.set(true);
  }

  onMovProductChange(): void {
    const pid = this.movForm.get('product_id')?.value;
    if (pid) {
      const cost = this.getProductCost(+pid);
      if (cost) this.movForm.patchValue({ unit_cost: cost });
    }
  }

  closeMovModal(): void { this.showMovModal.set(false); }

  saveMov(): void {
    if (this.movForm.invalid) return;
    this.savingMov.set(true);
    this.movServerErrors.set({});
    const raw  = this.movForm.getRawValue();
    const body: Partial<InventoryMovement> = {
      type:           raw.type as any,
      warehouse_id:   raw.warehouse_id!,
      product_id:     raw.product_id!,
      user_id:        raw.user_id!,
      quantity:       +raw.quantity!,
      unit_cost:      raw.unit_cost != null ? +raw.unit_cost : undefined,
      reference_type: raw.reference_type || undefined,
      reference_id:   raw.reference_id   || undefined,
      notes:          raw.notes          || undefined,
    };
    this.invService.createMovement(body).subscribe({
      next: () => {
        this.showMovModal.set(false);
        this.savingMov.set(false);
        this.showToast('Movimiento registrado', 'success');
        this.invService.getAll().subscribe(list => this.inventory.set(list));
        this.refreshTotal();
      },
      error: err => {
        if (err?.status === 422 && err?.error?.errors) this.movServerErrors.set(err.error.errors);
        else this.showToast(err?.error?.message ?? 'Error al registrar movimiento', 'error');
        this.savingMov.set(false);
      },
    });
  }

  movFieldError(field: string): string | null {
    const ctrl = this.movForm.get(field);
    if (ctrl?.invalid && ctrl?.touched) {
      if (ctrl.errors?.['required']) return 'Este campo es requerido';
      if (ctrl.errors?.['min'])      return 'El valor debe ser mayor a 0';
    }
    const e = this.movServerErrors()[field];
    return e?.length ? e[0] : null;
  }

  showToast(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 5000);
  }

  closeToast(): void { clearTimeout(this.toastTimer); this.toast.set(null); }
}
