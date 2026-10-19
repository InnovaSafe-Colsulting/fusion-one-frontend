import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { forkJoin, of, switchMap } from 'rxjs';
import { InventoryAdjustmentService } from '../../../core/services/inventory-adjustment.service';
import { InventoryService } from '../../../core/services/inventory.service';
import { ProductService, ActiveProduct } from '../../../core/services/product.service';
import { WarehouseService } from '../../../core/services/warehouse.service';
import { AuthService } from '../../../core/auth/auth.service';
import { InventoryAdjustment, InventoryAdjustmentItem } from '../../../core/models/inventory-adjustment.model';
import { Inventory } from '../../../core/models/inventory.model';

interface RowItem {
  inventory: Inventory;
  productName: string;
  physicalQty: string | number | null;
}

@Component({
  selector: 'app-physical-counts',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, DecimalPipe],
  templateUrl: './physical-counts.component.html',
  styleUrl: './physical-counts.component.scss',
})
export class PhysicalCountsComponent implements OnInit {
  private fb         = inject(FormBuilder);
  private adjService = inject(InventoryAdjustmentService);
  private invService = inject(InventoryService);
  private prodService = inject(ProductService);
  private whService   = inject(WarehouseService);
  private authService = inject(AuthService);

  // ── Data ──
  rows        = signal<RowItem[]>([]);
  products    = signal<ActiveProduct[]>([]);
  warehouses  = signal<any[]>([]);
  loading     = signal(true);
  filterText  = signal('');

  // ── User ──
  currentUserId   = signal<number | null>(null);
  currentUserName = signal<string>('');

  // ── Modal ──
  showModal    = signal(false);
  saving       = signal(false);
  editingAdj   = signal<InventoryAdjustment | null>(null);
  editingItem  = signal<InventoryAdjustmentItem | null>(null);
  editingInv   = signal<Inventory | null>(null);
  serverErrors = signal<Record<string, string[]>>({});

  // ── Delete ──
  toDelete = signal<RowItem | null>(null);

  toast = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  private toastTimer: any;

  form = this.fb.group({
    warehouse_id:      [null as number | null, Validators.required],
    product_id:        [null as number | null, Validators.required],
    reason:            [''],
    status:            ['1', Validators.required],
    previous_quantity: [{ value: 0, disabled: true }],
    new_quantity:      [null as number | null, [Validators.required, Validators.min(0)]],
  });

  difference = signal<number>(0);

  private updateDifference(): void {
    const raw = this.form.getRawValue();
    this.difference.set(Math.abs((+(raw.new_quantity ?? 0)) - (+(raw.previous_quantity ?? 0))));
  }

  filteredRows = computed(() => {
    const q = this.filterText().toLowerCase();
    if (!q) return this.rows();
    return this.rows().filter(r => r.productName.toLowerCase().includes(q));
  });

  readonly statusOptions = [
    { value: '1', label: 'Activo'   },
    { value: '0', label: 'Inactivo' },
  ];

  ngOnInit(): void {
    this.decodeUser();
    this.loadData();
    this.form.valueChanges.subscribe(() => this.updateDifference());
  }

  private decodeUser(): void {
    const token = this.authService.getToken();
    if (!token) return;
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      this.currentUserId.set(payload.sub ?? payload.id ?? null);
      this.currentUserName.set(payload.name ?? payload.email ?? 'Usuario');
    } catch { /* ignore */ }
  }

  private loadData(): void {
    this.loading.set(true);
    forkJoin({
      inventory:   this.invService.getAll(),
      activeItems: this.adjService.getActiveItems(),
      products:    this.prodService.getActive(),
      warehouses:  this.whService.getActive(),
    }).subscribe(({ inventory, activeItems, products, warehouses }) => {
      this.products.set(products);
      this.warehouses.set(warehouses);

      const activeMap = new Map<number, InventoryAdjustmentItem>();
      // last item wins (highest id = most recent)
      activeItems.forEach(item => {
        const existing = activeMap.get(item.product_id);
        if (!existing || item.id > existing.id) activeMap.set(item.product_id, item);
      });

      const productMap = new Map(products.map(p => [p.id, p.name]));

      this.rows.set(inventory.map(inv => ({
        inventory:   inv,
        productName: productMap.get(inv.product_id) ?? `Producto #${inv.product_id}`,
        physicalQty: activeMap.get(inv.product_id)?.new_quantity ?? null,
      })));

      this.loading.set(false);
    });
  }

  onSearch(val: string): void { this.filterText.set(val); }

  // ── Open modal ──
  openCreate(): void {
    this.editingAdj.set(null);
    this.editingItem.set(null);
    this.editingInv.set(null);
    this.serverErrors.set({});
    this.form.reset({ warehouse_id: null, product_id: null, reason: '', status: '1', previous_quantity: 0, new_quantity: null });
    this.showModal.set(true);
  }

  openEdit(row: RowItem): void {
    this.editingInv.set(row.inventory);
    this.serverErrors.set({});
    // Load adjustment for this product to pre-fill
    forkJoin({
      adjustments: this.adjService.getAll(),
      activeItems: this.adjService.getActiveItems(),
    }).subscribe(({ adjustments, activeItems }) => {
      const item = activeItems.filter(i => i.product_id === row.inventory.product_id)
                              .sort((a, b) => b.id - a.id)[0] ?? null;
      const adj  = item ? adjustments.find(a => a.id === item.adjustment_id) ?? null : null;
      this.editingAdj.set(adj);
      this.editingItem.set(item);
      this.form.reset({
        warehouse_id:      adj?.warehouse_id ?? null,
        product_id:        row.inventory.product_id,
        reason:            adj?.reason ?? '',
        status:            adj?.status ?? '1',
        previous_quantity: +row.inventory.quantity,
        new_quantity:      item ? +item.new_quantity : null,
      });
      this.showModal.set(true);
    });
  }

  closeModal(): void { this.showModal.set(false); }

  // ── Auto-fill previous_quantity on product change ──
  onProductChange(): void {
    const pid = this.form.get('product_id')?.value;
    if (!pid) return;
    this.invService.getByProductId(+pid).subscribe(inv => {
      this.form.patchValue({ previous_quantity: inv ? +inv.quantity : 0 });
      this.updateDifference();
    });
  }

  // ── Save ──
  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.serverErrors.set({});
    const raw  = this.form.getRawValue();

    // Validar duplicado solo en creación
    if (!this.editingAdj()) {
      const exists = this.rows().some(r =>
        r.inventory.warehouse_id === raw.warehouse_id &&
        r.inventory.product_id   === raw.product_id
      );
      if (exists) {
        this.saving.set(false);
        this.showToast('Este producto ya existe en esa bodega. Para ajustarlo, usa Editar.', 'error');
        return;
      }
    }
    const prev = +(raw.previous_quantity ?? 0);
    const next = +(raw.new_quantity ?? 0);
    const diff = Math.abs(next - prev);

    const adjBody: Partial<InventoryAdjustment> = {
      warehouse_id: raw.warehouse_id!,
      user_id:      this.currentUserId() ?? undefined,
      reason:       raw.reason || undefined,
      status:       raw.status!,
    };

    const adjId = this.editingAdj()?.id;

    const adj$ = adjId
      ? this.adjService.update(adjId, adjBody)
      : this.adjService.create(adjBody);

    adj$.pipe(
      switchMap(adj => {
        const itemBody: Partial<InventoryAdjustmentItem> = {
          adjustment_id:     adj.id,
          product_id:        raw.product_id!,
          previous_quantity: prev,
          new_quantity:      next,
          difference:        diff,
        };

        const itemId = this.editingItem()?.id;
        const item$  = itemId
          ? this.adjService.updateItem(itemId, itemBody)
          : this.adjService.createItem(itemBody);

        return forkJoin({ adj: of(adj), item: item$ });
      }),
      switchMap(({ adj, item }) => {
        const pid = raw.product_id!;
        const inv = this.editingInv() ?? this.rows().find(r => r.inventory.product_id === pid)?.inventory ?? null;

        const inv$ = inv
          ? this.invService.patchQuantities(inv.id, { quantity: next })
          : this.invService.create({ warehouse_id: raw.warehouse_id!, product_id: pid, quantity: next, average_cost: 0 });

        const mov$ = this.invService.createMovement({
          warehouse_id: raw.warehouse_id!,
          product_id:   pid,
          user_id:      this.currentUserId()!,
          type:         'adjustment',
          quantity:     diff,
          notes:        raw.reason || 'Conteo físico',
        });

        return forkJoin({ inv: inv$, mov: mov$ });
      })
    ).subscribe({
      next: () => {
        this.loadData();
        this.showModal.set(false);
        this.saving.set(false);
        this.showToast(adjId ? 'Conteo actualizado' : 'Conteo registrado', 'success');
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
      if (ctrl.errors?.['required']) return 'Este campo es requerido';
      if (ctrl.errors?.['min'])      return 'El valor mínimo es 0';
    }
    const e = this.serverErrors()[field];
    return e?.length ? e[0] : null;
  }

  // ── Delete ──
  confirmDelete(row: RowItem): void { this.toDelete.set(row); }
  cancelDelete(): void              { this.toDelete.set(null); }

  doDelete(): void {
    const row = this.toDelete();
    if (!row) return;
    this.adjService.getActiveItems().subscribe(items => {
      const item = items.filter(i => i.product_id === row.inventory.product_id)
                        .sort((a, b) => b.id - a.id)[0];
      if (!item) { this.toDelete.set(null); this.showToast('No hay ajuste para eliminar', 'error'); return; }
      this.adjService.deleteItem(item.id).pipe(
        switchMap(() => this.adjService.delete(item.adjustment_id))
      ).subscribe({
        next: () => {
          this.loadData();
          this.toDelete.set(null);
          this.showToast('Conteo eliminado', 'success');
        },
        error: (err: any) => {
          this.toDelete.set(null);
          this.showToast(err?.error?.message ?? 'Error al eliminar', 'error');
        },
      });
    });
  }

  showToast(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 5000);
  }

  closeToast(): void { clearTimeout(this.toastTimer); this.toast.set(null); }
}
