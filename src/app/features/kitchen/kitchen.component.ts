import { Component, inject, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { KitchenService, Dish, KitchenOrder } from './kitchen.service';
import { ActiveProduct } from '../../core/services/product.service';
import { CategoryActive } from '../../core/models/category.model';
import { AuthService } from '../../core/auth/auth.service';

type KitchenTab = 'dishes' | 'preparation' | 'orders';
type OrderStatus = 'received' | 'started' | 'ready' | 'delivered';

interface IngredientLine {
  product_id: number;
  quantity: number;
  unit: string;
  total: number;
}

@Component({
  selector: 'app-kitchen',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './kitchen.component.html',
  styleUrl: './kitchen.component.scss',
})
export class KitchenComponent implements OnInit, OnDestroy {
  private svc      = inject(KitchenService);
  private fb        = inject(FormBuilder);
  private authSvc   = inject(AuthService);
  private es: EventSource | null = null;

  activeTab    = signal<KitchenTab>('dishes');
  dishes       = signal<Dish[]>([]);
  categories   = signal<CategoryActive[]>([]);
  products     = signal<ActiveProduct[]>([]);
  orders       = signal<KitchenOrder[]>([]);

  loading      = signal(true);
  loadingOrders = signal(true);
  saving       = signal(false);
  showModal    = signal(false);
  editingId    = signal<number | null>(null);
  toDelete     = signal<Dish | null>(null);

  // Preparation tab
  showPrepareModal  = signal(false);
  preparingDish     = signal<Dish | null>(null);
  prepareOrderId    = signal<number | null>(null);
  prepareError      = signal<string | null>(null);
  preparing         = signal(false);

  toast        = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  serverErrors = signal<Record<string, string[]>>({});
  private toastTimer: any;

  // Ingredient lines for dish form
  ingredientLines = signal<IngredientLine[]>([]);

  form = this.fb.group({
    category_id:      [null as number | null],
    name:             ['', Validators.required],
    description:      [''],
    preparation_time: [0, [Validators.required, Validators.min(1)]],
    status:           ['active'],
  });

  ngOnInit(): void {
    this.loadDishes();
    this.svc.getCategories().subscribe({ next: list => this.categories.set(list) });
    this.svc.getProducts().subscribe({ next: list => this.products.set(list) });
    this.loadOrders();
  }

  ngOnDestroy(): void {
    this.closeStream();
    clearTimeout(this.toastTimer);
  }

  // --- Dishes ---
  loadDishes(): void {
    this.loading.set(true);
    this.svc.getDishes().subscribe({
      next: list => { this.dishes.set(list); this.loading.set(false); },
      error: ()   => this.loading.set(false),
    });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.serverErrors.set({});
    this.ingredientLines.set([]);
    this.form.reset({ status: 'active', preparation_time: 0 });
    this.showModal.set(true);
  }

  openEdit(dish: Dish): void {
    this.editingId.set(dish.id);
    this.serverErrors.set({});
    this.ingredientLines.set(dish.ingredients.map(i => ({
      product_id: i.product_id,
      quantity:   +i.quantity,
      unit:       i.unit,
      total:      +i.total,
    })));
    this.form.patchValue({
      category_id:      dish.category_id,
      name:             dish.name,
      description:      dish.description ?? '',
      preparation_time: dish.preparation_time,
      status:           dish.status,
    });
    this.showModal.set(true);
  }

  closeModal(): void { this.showModal.set(false); }

  addIngredientLine(): void {
    this.ingredientLines.update(l => [...l, { product_id: 0, quantity: 1, unit: 'und', total: 0 }]);
  }

  removeIngredientLine(i: number): void {
    this.ingredientLines.update(l => l.filter((_, idx) => idx !== i));
  }

  updateIngredientLine(i: number, field: keyof IngredientLine, val: string): void {
    this.ingredientLines.update(l => l.map((line, idx) =>
      idx === i ? { ...line, [field]: field === 'unit' ? val : +val } : line
    ));
  }

  save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving.set(true);
    this.serverErrors.set({});
    const raw = this.form.getRawValue() as any;
    const body: any = {
      branch_id:        this.svc.branchId,
      category_id:      raw.category_id || null,
      name:             raw.name,
      description:      raw.description,
      preparation_time: raw.preparation_time,
      status:           raw.status,
    };
    const lines = this.ingredientLines().filter(l => l.product_id > 0);
    if (lines.length) body.ingredients = lines;

    const id   = this.editingId();
    const req$ = id ? this.svc.updateDish(id, body) : this.svc.createDish(body);
    req$.subscribe({
      next: () => { this.loadDishes(); this.showModal.set(false); this.saving.set(false); this.showToast(id ? 'Plato actualizado' : 'Plato creado', 'success'); },
      error: (err: any) => {
        if (err?.status === 422) this.serverErrors.set(err.error.errors ?? {});
        else this.showToast(err?.error?.message ?? 'Error al guardar', 'error');
        this.saving.set(false);
      },
    });
  }

  toggleDishStatus(dish: Dish): void {
    this.svc.toggleDishStatus(dish.id).subscribe({
      next: updated => this.dishes.update(list => list.map(d => d.id === dish.id ? { ...d, status: updated.status } : d)),
      error: () => this.showToast('Error al cambiar estado', 'error'),
    });
  }

  confirmDelete(dish: Dish): void { this.toDelete.set(dish); }
  cancelDelete(): void            { this.toDelete.set(null); }

  doDelete(): void {
    const dish = this.toDelete();
    if (!dish) return;
    this.svc.deleteDish(dish.id).subscribe({
      next: () => { this.dishes.update(l => l.filter(d => d.id !== dish.id)); this.toDelete.set(null); this.showToast('Plato eliminado', 'success'); },
      error: (err: any) => { this.toDelete.set(null); this.showToast(err?.error?.message ?? 'Error al eliminar', 'error'); },
    });
  }

  ingredientNames(dish: Dish): string {
    return dish.ingredients.map(i => i.product?.name ?? `#${i.product_id}`).join(', ') || '—';
  }

  productName(id: number): string {
    return this.products().find(p => p.id === id)?.name ?? `#${id}`;
  }

  // --- Preparation ---
  openPrepare(dish: Dish): void {
    this.preparingDish.set(dish);
    this.prepareOrderId.set(null);
    this.prepareError.set(null);
    this.showPrepareModal.set(true);
  }

  closePrepareModal(): void { this.showPrepareModal.set(false); }

  confirmPrepare(): void {
    const dish    = this.preparingDish();
    const orderId = this.prepareOrderId();
    if (!dish || !orderId) return;
    this.preparing.set(true);
    this.prepareError.set(null);
    this.svc.prepareDish(dish.id, orderId).subscribe({
      next: res => { this.preparing.set(false); this.showPrepareModal.set(false); this.showToast(res.message, 'success'); },
      error: (err: any) => { this.prepareError.set(err?.error?.message ?? 'Error al preparar'); this.preparing.set(false); },
    });
  }

  // --- Orders ---
  loadOrders(): void {
    this.loadingOrders.set(true);
    this.svc.getKitchenOrders().subscribe({
      next: list => { this.orders.set(list); this.loadingOrders.set(false); },
      error: ()   => this.loadingOrders.set(false),
    });
  }

  openStream(): void {
    this.closeStream();
    const token = this.authSvc.getToken();
    if (!token) return;
    this.loadingOrders.set(true);
    this.es = this.svc.streamOrders(token);
    this.es.onmessage = (e) => {
      this.orders.set(JSON.parse(e.data));
      this.loadingOrders.set(false);
    };
    this.es.onerror = () => {
      this.closeStream();
      this.loadingOrders.set(false);
    };
  }

  private closeStream(): void {
    this.es?.close();
    this.es = null;
  }

  onTabChange(tab: KitchenTab): void {
    this.activeTab.set(tab);
    if (tab === 'orders') {
      this.openStream();
    } else {
      this.closeStream();
    }
  }

  updateOrderStatus(order: KitchenOrder, status: OrderStatus): void {
    this.svc.updateOrderStatus(order.id, status).subscribe({
      next: updated => this.orders.update(list => list.map(o => o.id === order.id ? updated : o)),
      error: () => this.showToast('Error al actualizar estado', 'error'),
    });
  }

  nextStatus(status: OrderStatus): OrderStatus | null {
    const map: Record<OrderStatus, OrderStatus | null> = {
      received: 'started', started: 'ready', ready: 'delivered', delivered: null,
    };
    return map[status];
  }

  nextStatusLabel(status: OrderStatus): string {
    const map: Record<OrderStatus, string> = {
      received: 'Iniciar', started: 'Listo', ready: 'Entregar', delivered: '',
    };
    return map[status];
  }

  statusLabel(status: OrderStatus): string {
    const map: Record<OrderStatus, string> = {
      received: 'Recibido', started: 'Iniciado', ready: 'Listo', delivered: 'Entregado',
    };
    return map[status];
  }

  statusClass(status: OrderStatus): string {
    const map: Record<OrderStatus, string> = {
      received: 'badge--received', started: 'badge--started', ready: 'badge--ready', delivered: 'badge--delivered',
    };
    return map[status];
  }

  formatTime(val: string | null): string {
    if (!val) return '—';
    return new Date(val).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
  }

  fieldError(field: string): string | null {
    const ctrl = this.form.get(field);
    if (ctrl?.invalid && ctrl?.touched) {
      if (ctrl.errors?.['required']) return 'Requerido';
      if (ctrl.errors?.['min'])      return 'Debe ser mayor a 0';
    }
    return this.serverErrors()[field]?.[0] ?? null;
  }

  showToast(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 5000);
  }
}
