import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { OrdersService, Order, OrderItem, Customer, OrderStatus, OrderType, ItemStatus } from './orders.service';
import { InvoicesService } from '../invoices/invoices.service';
import { UserService } from '../../../core/services/user.service';
import { ProductService, ActiveProduct } from '../../../core/services/product.service';
import { VariantService } from '../../../core/services/variant.service';
import { TablesService, RestaurantTable } from '../tables/tables.service';
import { User } from '../../../core/models/user.model';
import { Variant } from '../../../core/models/variant.model';

interface ItemRow extends OrderItem {
  _variants: Variant[];
  _loadingVariants: boolean;
}

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule],
  templateUrl: './orders.component.html',
  styleUrl: './orders.component.scss',
})
export class OrdersComponent implements OnInit {
  private svc         = inject(OrdersService);
  private userSvc     = inject(UserService);
  private prodSvc     = inject(ProductService);
  private variantSvc  = inject(VariantService);
  private tablesSvc   = inject(TablesService);
  private invoicesSvc = inject(InvoicesService);
  private fb          = inject(FormBuilder);

  orders      = signal<Order[]>([]);
  users       = signal<User[]>([]);
  waiters     = computed(() => this.users().filter(u => u.roles?.some(r => r.slug === 'waiter')));
  products    = signal<ActiveProduct[]>([]);
  customers   = signal<Customer[]>([]);
  tables      = signal<RestaurantTable[]>([]);
  loading     = signal(true);
  saving      = signal(false);

  filterStatus = signal('');
  filterType   = signal('');

  sortCol = signal<string | null>(null);
  sortDir = signal<'asc' | 'desc' | null>(null);

  toggleSort(col: string): void {
    if (this.sortCol() !== col) {
      this.sortCol.set(col);
      this.sortDir.set('asc');
    } else if (this.sortDir() === 'asc') {
      this.sortDir.set('desc');
    } else {
      this.sortCol.set(null);
      this.sortDir.set(null);
    }
  }

  sortIcon(col: string): string {
    if (this.sortCol() !== col) return '⇅';
    return this.sortDir() === 'asc' ? '▲' : '▼';
  }

  showModal    = signal(false);
  editingId    = signal<number | null>(null);
  serverErrors = signal<Record<string, string[]>>({});
  toDelete     = signal<Order | null>(null);
  toast        = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  private toastTimer: any;

  // Customer inline
  showNewCustomer = signal(false);
  savingCustomer  = signal(false);

  // Items
  itemRows = signal<ItemRow[]>([]);
  showAddItemRow = signal(false);
  newItem = signal<Partial<ItemRow>>({ product_id: undefined, product_variant_id: null, quantity: 1, unit_price: 0, discount: 0, notes: '', status: 'pending', _variants: [], _loadingVariants: false });

  filteredOrders = computed(() => {
    let list = this.orders();
    const s = this.filterStatus();
    const t = this.filterType();
    if (s) list = list.filter(o => o.status === s);
    if (t) list = list.filter(o => o.type === t);

    const col = this.sortCol();
    const dir = this.sortDir();
    if (col && dir) {
      list = [...list].sort((a, b) => {
        let av: any, bv: any;
        switch (col) {
          case 'order_number': av = a.order_number;   bv = b.order_number;   break;
          case 'user':         av = this.userName(a.user_id);  bv = this.userName(b.user_id);  break;
          case 'table':        av = this.tableName(a.table_id); bv = this.tableName(b.table_id); break;
          case 'status':       av = a.status;         bv = b.status;         break;
          case 'subtotal':     av = +a.subtotal;      bv = +b.subtotal;      break;
          case 'discount':     av = +a.discount;      bv = +b.discount;      break;
          case 'tax':          av = +a.tax;           bv = +b.tax;           break;
          case 'tip':          av = +a.tip;           bv = +b.tip;           break;
          case 'total':        av = +a.total;         bv = +b.total;         break;
          default:             return 0;
        }
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return list;
  });

  readonly statusOptions: { value: OrderStatus | ''; label: string }[] = [
    { value: '',           label: 'Todos'        },
    { value: 'open',       label: 'Abierta'      },
    { value: 'in_progress',label: 'En progreso'  },
    { value: 'ready',      label: 'Lista'        },
    { value: 'closed',     label: 'Cerrada'      },
    { value: 'cancelled',  label: 'Cancelada'    },
  ];

  readonly typeOptions: { value: OrderType | ''; label: string }[] = [
    { value: '',         label: 'Todos'       },
    { value: 'table',    label: 'Mesa'        },
    { value: 'takeaway', label: 'Para llevar' },
    { value: 'delivery', label: 'Delivery'    },
  ];

  readonly itemStatusOptions: { value: ItemStatus; label: string }[] = [
    { value: 'pending',     label: 'Pendiente'    },
    { value: 'in_progress', label: 'En progreso'  },
    { value: 'ready',       label: 'Listo'        },
    { value: 'delivered',   label: 'Entregado'    },
    { value: 'cancelled',   label: 'Cancelado'    },
  ];

  readonly docTypes = ['CC', 'CE', 'NIT', 'Pasaporte', 'TI'];

  orderForm = this.fb.group({
    user_id:      [null as number | null, Validators.required],
    customer_id:  [null as number | null],
    table_id:     [null as number | null],
    order_number: [null as number | null],
    type:         ['table' as OrderType, Validators.required],
    status:       ['open' as OrderStatus, Validators.required],
    subtotal:     [0],
    discount:     [0],
    tax:          [0],
    tip:          [0],
    total:        [0],
    notes:        [''],
    opened_at:    [null as string | null],
    closed_at:    [null as string | null],
  });

  customerForm = this.fb.group({
    document_type:   ['', Validators.required],
    document_number: ['', Validators.required],
    first_name:      ['', Validators.required],
    last_name:       ['', Validators.required],
    email:           ['', Validators.email],
    phone:           [''],
    birthdate:       [''],
    comments:        [''],
    is_active:       [true],
  });

  ngOnInit(): void {
    this.loadAll();
    forkJoin({
      users:     this.userSvc.getUsers(),
      products:  this.prodSvc.getActive(),
      customers: this.svc.getCustomers(),
      tables:    this.tablesSvc.getAll(),
    }).subscribe(({ users, products, customers, tables }) => {
      this.users.set(users);
      this.products.set(products);
      this.customers.set(customers);
      this.tables.set(tables);
    });
  }

  loadAll(): void {
    this.loading.set(true);
    this.svc.getAll().subscribe({
      next: orders => { this.orders.set(orders); this.loading.set(false); },
      error: () => this.loading.set(false),
    });
  }

  userName(id: number | null): string {
    if (!id) return '—';
    const u = this.users().find(u => u.id === id);
    return u ? `${u.first_name} ${u.last_name}` : `#${id}`;
  }

  tableName(id: number | null): string {
    if (!id) return '—';
    return this.tables().find(t => t.id === id)?.name ?? `#${id}`;
  }

  customerName(id: number | null): string {
    if (!id) return '—';
    const c = this.customers().find(c => c.id === id);
    return c ? `${c.first_name} ${c.last_name}` : `#${id}`;
  }

  statusBadge(status: OrderStatus): { label: string; cls: string } {
    const map: Record<OrderStatus, { label: string; cls: string }> = {
      open:        { label: 'Abierta',     cls: 'badge--open'        },
      in_progress: { label: 'En progreso', cls: 'badge--in-progress' },
      ready:       { label: 'Lista',       cls: 'badge--ready'       },
      closed:      { label: 'Cerrada',     cls: 'badge--closed'      },
      cancelled:   { label: 'Cancelada',   cls: 'badge--cancelled'   },
    };
    return map[status] ?? { label: status, cls: '' };
  }

  formatCurrency(val: string | number | null): string {
    if (val === null || val === undefined) return '—';
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(+val);
  }

  // ── Modal ──
  private nextOrderNumber(): number {
    const nums = this.orders().map(o => o.order_number).filter(n => n != null);
    return nums.length ? Math.max(...nums) + 1 : 1;
  }

  openCreate(): void {
    this.editingId.set(null);
    this.serverErrors.set({});
    this.itemRows.set([]);
    this.showNewCustomer.set(false);
    this.showAddItemRow.set(false);
    this.orderForm.reset({ user_id: null, customer_id: null, table_id: null, order_number: this.nextOrderNumber(), type: 'table', status: 'open', subtotal: 0, discount: 0, tax: 0, tip: 0, total: 0, notes: '', opened_at: null, closed_at: null });
    this.customerForm.reset({ document_type: '', document_number: '', first_name: '', last_name: '', email: '', phone: '', birthdate: '', comments: '', is_active: true });
    this.showModal.set(true);
  }

  openEdit(order: Order): void {
    this.editingId.set(order.id);
    this.serverErrors.set({});
    this.showNewCustomer.set(false);
    this.showAddItemRow.set(false);
    this.orderForm.patchValue({
      user_id:      order.user_id,
      customer_id:  order.customer_id,
      table_id:     order.table_id,
      order_number: order.order_number,
      type:         order.type,
      status:       order.status,
      subtotal:     +order.subtotal,
      discount:     +order.discount,
      tax:          +order.tax,
      tip:          +order.tip,
      total:        +order.total,
      notes:        order.notes ?? '',
      opened_at:    order.opened_at ? order.opened_at.slice(0, 16) : null,
      closed_at:    order.closed_at ? order.closed_at.slice(0, 16) : null,
    });
    const rows: ItemRow[] = (order.items ?? []).map(i => ({ ...i, _variants: [], _loadingVariants: false }));
    this.itemRows.set(rows);
    rows.forEach((row, idx) => { if (row.product_id) this.loadVariantsForRow(idx, row.product_id); });
    this.showModal.set(true);
  }

  closeModal(): void { this.showModal.set(false); }

  save(): void {
    if (this.orderForm.invalid) return;
    this.saving.set(true);
    this.serverErrors.set({});
    const raw = this.orderForm.getRawValue();
    const body = { ...raw, items: this.itemRows().map(({ _variants, _loadingVariants, ...item }) => item) };
    const id = this.editingId();
    const req$ = id ? this.svc.update(id, body as any) : this.svc.create(body as any);
    req$.subscribe({
      next: () => {
        this.loadAll();
        this.showModal.set(false);
        this.saving.set(false);
        this.showToast(id ? 'Pedido actualizado' : 'Pedido creado', 'success');
      },
      error: (err: any) => {
        if (err?.status === 422 && err?.error?.errors) this.serverErrors.set(err.error.errors);
        else this.showToast(err?.error?.message ?? 'Error al guardar', 'error');
        this.saving.set(false);
      },
    });
  }

  fieldError(field: string): string | null {
    const ctrl = this.orderForm.get(field);
    if (ctrl?.invalid && ctrl?.touched) {
      if (ctrl.errors?.['required']) return 'Este campo es requerido';
      if (ctrl.errors?.['email'])    return 'Correo inválido';
    }
    const e = this.serverErrors()[field];
    return e?.length ? e[0] : null;
  }

  customerFieldError(field: string): string | null {
    const ctrl = this.customerForm.get(field);
    if (ctrl?.invalid && ctrl?.touched) {
      if (ctrl.errors?.['required']) return 'Este campo es requerido';
      if (ctrl.errors?.['email'])    return 'Correo inválido';
    }
    return null;
  }

  // ── Customer inline ──
  saveCustomer(): void {
    if (this.customerForm.invalid) { this.customerForm.markAllAsTouched(); return; }
    this.savingCustomer.set(true);
    this.svc.createCustomer(this.customerForm.getRawValue() as any).subscribe({
      next: customer => {
        this.customers.update(list => [...list, customer]);
        this.orderForm.patchValue({ customer_id: customer.id });
        this.showNewCustomer.set(false);
        this.savingCustomer.set(false);
        this.customerForm.reset();
      },
      error: (err: any) => {
        this.showToast(err?.error?.message ?? 'Error al crear cliente', 'error');
        this.savingCustomer.set(false);
      },
    });
  }

  // ── Items ──
  loadVariantsForRow(idx: number, productId: number): void {
    this.itemRows.update(rows => rows.map((r, i) => i === idx ? { ...r, _loadingVariants: true } : r));
    this.variantSvc.search({ product_id: productId }).subscribe(res => {
      this.itemRows.update(rows => rows.map((r, i) => i === idx ? { ...r, _variants: res.data, _loadingVariants: false } : r));
    });
  }

  onRowProductChange(idx: number, productId: string): void {
    const prod = this.products().find(p => p.id === +productId);
    this.itemRows.update(rows => rows.map((r, i) => i === idx
      ? { ...r, product_id: +productId, unit_price: prod?.price ?? 0, product_variant_id: null, _variants: [], _loadingVariants: false }
      : r
    ));
    if (productId) this.loadVariantsForRow(idx, +productId);
  }

  updateRow(idx: number, field: keyof ItemRow, value: any): void {
    this.itemRows.update(rows => rows.map((r, i) => i === idx ? { ...r, [field]: value } : r));
  }

  removeRow(idx: number): void {
    this.itemRows.update(rows => rows.filter((_, i) => i !== idx));
  }

  onNewItemProductChange(productId: string): void {
    const prod = this.products().find(p => p.id === +productId);
    this.newItem.update(i => ({ ...i, product_id: +productId, unit_price: prod?.price ?? 0, product_variant_id: null, _variants: [], _loadingVariants: true }));
    this.variantSvc.search({ product_id: +productId }).subscribe(res => {
      this.newItem.update(i => ({ ...i, _variants: res.data, _loadingVariants: false }));
    });
  }

  addItemRow(): void {
    const item = this.newItem();
    if (!item.product_id) return;
    this.itemRows.update(rows => [...rows, { ...item, _variants: item._variants ?? [], _loadingVariants: false } as ItemRow]);
    this.newItem.set({ product_id: undefined, product_variant_id: null, quantity: 1, unit_price: 0, discount: 0, notes: '', status: 'pending', _variants: [], _loadingVariants: false });
    this.showAddItemRow.set(false);
  }

  closingOrder = signal<Order | null>(null);

  openCloseConfirm(order: Order): void { this.closingOrder.set(order); }
  cancelClose(): void                  { this.closingOrder.set(null); }

  confirmClose(): void {
    const order = this.closingOrder();
    if (!order) return;
    this.svc.patchField(order.id, 'status', 'closed').subscribe({
      next: () => {
        this.orders.update(list => list.map(o => o.id === order.id ? { ...o, status: 'closed' } : o));
        this.invoicesSvc.create({
          order_id:    order.id,
          customer_id: order.customer_id,
          prefix:      'POS',
          subtotal:    +order.subtotal,
          discount:    +order.discount,
          tax:         +order.tax,
          tip:         +order.tip,
          total:       +order.total,
        }).subscribe({
          next: inv => this.showToast(`Pedido cerrado · Comprobante POS-${inv.invoice_number}`, 'success'),
          error: ()  => this.showToast('Pedido cerrado, pero falló el comprobante', 'error'),
        });
        this.closingOrder.set(null);
      },
      error: (err: any) => {
        this.closingOrder.set(null);
        this.showToast(err?.error?.message ?? 'Error al cerrar pedido', 'error');
      },
    });
  }
  confirmDelete(order: Order): void { this.toDelete.set(order); }
  cancelDelete(): void              { this.toDelete.set(null); }

  doDelete(): void {
    const order = this.toDelete();
    if (!order) return;
    this.svc.delete(order.id).subscribe({
      next: () => {
        this.orders.update(list => list.filter(o => o.id !== order.id));
        this.toDelete.set(null);
        this.showToast('Pedido eliminado', 'success');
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
