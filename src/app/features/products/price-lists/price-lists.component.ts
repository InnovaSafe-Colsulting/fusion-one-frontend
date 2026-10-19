import { Component, inject, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, forkJoin } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { PriceListService, ActiveCustomer, ActiveTable } from '../../../core/services/price-list.service';
import { ProductService, ActiveProduct } from '../../../core/services/product.service';
import { PriceList, PriceListItem, PriceListType } from '../../../core/models/price-list.model';

type Tab = 'lists' | 'assignments';

@Component({
  selector: 'app-price-lists',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule],
  templateUrl: './price-lists.component.html',
  styleUrl: './price-lists.component.scss',
})
export class PriceListsComponent implements OnInit, OnDestroy {
  private fb              = inject(FormBuilder);
  private plService       = inject(PriceListService);
  private productService  = inject(ProductService);

  activeTab = signal<Tab>('lists');

  readonly typeOptions: { value: PriceListType; label: string }[] = [
    { value: 'product',  label: 'Producto' },
    { value: 'customer', label: 'Cliente' },
    { value: 'channel',  label: 'Canal' },
    { value: 'table',    label: 'Mesa' },
    { value: 'time',     label: 'Tiempo' },
    { value: 'event',    label: 'Evento' },
  ];

  readonly typeLabels: Record<string, string> = {
    product: 'Producto', customer: 'Cliente', channel: 'Canal',
    table: 'Mesa', time: 'Tiempo', event: 'Evento',
  };

  // ── Tab 1: Listas de precios ──
  priceLists     = signal<PriceList[]>([]);
  plLoading      = signal(true);
  plFilterText   = signal('');
  showPlModal    = signal(false);
  editingPlId    = signal<number | null>(null);
  savingPl       = signal(false);
  togglingPlId   = signal<number | null>(null);
  toDeletePl     = signal<PriceList | null>(null);
  plServerErrors = signal<Record<string, string[]>>({});

  plForm = this.fb.group({
    name:        ['', [Validators.required, Validators.maxLength(100)]],
    type:        ['product' as PriceListType, Validators.required],
    description: [''],
    is_default:  [false],
    is_active:   [true],
  });

  filteredPriceLists = computed(() => {
    const q = this.plFilterText().toLowerCase();
    return q ? this.priceLists().filter(p => p.name.toLowerCase().includes(q)) : this.priceLists();
  });

  // ── Tab 2: Asignaciones ──
  items          = signal<PriceListItem[]>([]);
  itemLoading    = signal(true);
  itemFilterPlId = signal<number | null>(null);
  showItemModal  = signal(false);
  editingItemId  = signal<number | null>(null);
  savingItem     = signal(false);
  toDeleteItem   = signal<PriceListItem | null>(null);
  itemServerErrors = signal<Record<string, string[]>>({});

  // Entity selects data
  activeProducts  = signal<ActiveProduct[]>([]);
  activeCustomers = signal<ActiveCustomer[]>([]);
  activeTables    = signal<ActiveTable[]>([]);
  entityLoading   = signal(false);

  itemForm = this.fb.group({
    price_list_id: [null as number | null, Validators.required],
    entity_type:   ['product', Validators.required],
    entity_id:     [null as number | null, Validators.required],
    price:         [0, [Validators.required, Validators.min(0)]],
    time_from:     [''],
    time_to:       [''],
  });

  selectedEntityType = signal<string>('product');

  filteredItems = computed(() => {
    const id = this.itemFilterPlId();
    return id ? this.items().filter(i => i.price_list_id === id) : this.items();
  });

  toast = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  private toastTimer: any;
  private plSearch$ = new Subject<string>();
  private sub = new Subscription();

  ngOnInit(): void {
    this.loadPriceLists();
    this.loadAllItems();
    forkJoin({
      products:  this.productService.getActive(),
      customers: this.plService.getActiveCustomers(),
      tables:    this.plService.getActiveTables(),
    }).subscribe(({ products, customers, tables }) => {
      this.activeProducts.set(products);
      this.activeCustomers.set(customers);
      this.activeTables.set(tables);
    });
    this.sub.add(this.plSearch$.pipe(debounceTime(300), distinctUntilChanged()).subscribe(v => this.plFilterText.set(v)));
  }

  ngOnDestroy(): void { this.sub.unsubscribe(); clearTimeout(this.toastTimer); }

  setTab(tab: Tab): void { this.activeTab.set(tab); }

  // ── Price Lists ──
  loadPriceLists(): void {
    this.plLoading.set(true);
    this.plService.getAll().subscribe({
      next: list => { this.priceLists.set(list); this.plLoading.set(false); },
      error: () => this.plLoading.set(false),
    });
  }

  onPlSearch(val: string): void { this.plSearch$.next(val); }

  openCreatePl(): void {
    this.editingPlId.set(null);
    this.plServerErrors.set({});
    this.plForm.reset({ name: '', type: 'product', description: '', is_default: false, is_active: true });
    this.showPlModal.set(true);
  }

  openEditPl(pl: PriceList): void {
    this.editingPlId.set(pl.id);
    this.plServerErrors.set({});
    this.plForm.patchValue({ name: pl.name, type: pl.type, description: pl.description ?? '', is_default: pl.is_default, is_active: pl.is_active });
    this.showPlModal.set(true);
  }

  closePlModal(): void { this.showPlModal.set(false); }

  savePl(): void {
    if (this.plForm.invalid) return;
    this.savingPl.set(true);
    this.plServerErrors.set({});
    const body = this.plForm.getRawValue();
    const id   = this.editingPlId();
    const req$ = id ? this.plService.update(id, body as any) : this.plService.create(body as any);
    req$.subscribe({
      next: saved => {
        this.priceLists.update(list => id ? list.map(x => x.id === id ? { ...x, ...saved } : x) : [...list, saved]);
        this.showPlModal.set(false);
        this.savingPl.set(false);
        this.showToast(id ? 'Lista actualizada' : 'Lista creada', 'success');
      },
      error: err => {
        if (err?.status === 422 && err?.error?.errors) this.plServerErrors.set(err.error.errors);
        else this.showToast('Error al guardar', 'error');
        this.savingPl.set(false);
      },
    });
  }

  plFieldError(field: string): string | null {
    const e = this.plServerErrors()[field];
    return e?.length ? e[0] : null;
  }

  togglePlStatus(pl: PriceList): void {
    this.togglingPlId.set(pl.id);
    this.plService.toggleStatus(pl.id).subscribe({
      next: updated => {
        this.priceLists.update(list => list.map(x => x.id === pl.id ? { ...x, is_active: updated?.is_active ?? !pl.is_active } : x));
        this.togglingPlId.set(null);
      },
      error: () => this.togglingPlId.set(null),
    });
  }

  confirmDeletePl(pl: PriceList): void { this.toDeletePl.set(pl); }
  cancelDeletePl(): void               { this.toDeletePl.set(null); }

  doDeletePl(): void {
    const pl = this.toDeletePl();
    if (!pl) return;
    this.plService.delete(pl.id).subscribe({
      next: () => {
        this.priceLists.update(list => list.filter(x => x.id !== pl.id));
        this.toDeletePl.set(null);
        this.showToast('Lista eliminada', 'success');
      },
      error: () => { this.toDeletePl.set(null); this.showToast('Error al eliminar', 'error'); },
    });
  }

  // ── Items ──
  loadAllItems(): void {
    this.itemLoading.set(true);
    // Load items for all price lists via individual calls after lists load
    this.plService.getAll().subscribe(lists => {
      if (!lists.length) { this.itemLoading.set(false); return; }
      forkJoin(lists.map(pl => this.plService.getItems(pl.id))).subscribe({
        next: results => {
          this.items.set(results.flat());
          this.itemLoading.set(false);
        },
        error: () => this.itemLoading.set(false),
      });
    });
  }

  getPriceListName(id: number): string {
    return this.priceLists().find(p => p.id === id)?.name ?? `Lista #${id}`;
  }

  getEntityLabel(item: PriceListItem): string {
    const type = this.normalizeEntityType(item.entity_type);
    const label = this.typeLabels[type] ?? type;
    return `${label} #${item.entity_id}`;
  }

  normalizeEntityType(raw: string): string {
    if (raw.includes('Product'))  return 'product';
    if (raw.includes('Customer')) return 'customer';
    if (raw.includes('Channel'))  return 'channel';
    if (raw.includes('Table'))    return 'table';
    if (raw.includes('Time'))     return 'time';
    if (raw.includes('Event'))    return 'event';
    return raw;
  }

  onEntityTypeChange(): void {
    this.selectedEntityType.set(this.itemForm.get('entity_type')!.value ?? 'product');
    this.itemForm.patchValue({ entity_id: null, time_from: '', time_to: '' });
  }

  openCreateItem(): void {
    this.editingItemId.set(null);
    this.itemServerErrors.set({});
    this.itemForm.reset({ price_list_id: null, entity_type: 'product', entity_id: null, price: 0, time_from: '', time_to: '' });
    this.selectedEntityType.set('product');
    this.showItemModal.set(true);
  }

  openEditItem(item: PriceListItem): void {
    this.editingItemId.set(item.id);
    this.itemServerErrors.set({});
    const type = this.normalizeEntityType(item.entity_type);
    this.itemForm.patchValue({
      price_list_id: item.price_list_id,
      entity_type:   type,
      entity_id:     item.entity_id,
      price:         +item.price,
    });
    this.selectedEntityType.set(type);
    this.showItemModal.set(true);
  }

  closeItemModal(): void { this.showItemModal.set(false); }

  saveItem(): void {
    if (this.itemForm.invalid) return;
    this.savingItem.set(true);
    this.itemServerErrors.set({});
    const raw = this.itemForm.getRawValue();
    const body: any = {
      price_list_id: raw.price_list_id,
      entity_type:   raw.entity_type,
      entity_id:     raw.entity_type === 'time' ? 0 : raw.entity_id,
      price:         +raw.price!,
    };
    if (raw.entity_type === 'time') {
      body['time_from'] = raw.time_from;
      body['time_to']   = raw.time_to;
    }
    const id   = this.editingItemId();
    const req$ = id ? this.plService.updateItem(id, body) : this.plService.createItem(body);
    req$.subscribe({
      next: saved => {
        this.items.update(list => id ? list.map(x => x.id === id ? { ...x, ...saved } : x) : [...list, saved]);
        this.showItemModal.set(false);
        this.savingItem.set(false);
        this.showToast(id ? 'Asignación actualizada' : 'Asignación creada', 'success');
      },
      error: err => {
        if (err?.status === 422 && err?.error?.errors) this.itemServerErrors.set(err.error.errors);
        else this.showToast('Error al guardar', 'error');
        this.savingItem.set(false);
      },
    });
  }

  itemFieldError(field: string): string | null {
    const e = this.itemServerErrors()[field];
    return e?.length ? e[0] : null;
  }

  confirmDeleteItem(item: PriceListItem): void { this.toDeleteItem.set(item); }
  cancelDeleteItem(): void                     { this.toDeleteItem.set(null); }

  doDeleteItem(): void {
    const item = this.toDeleteItem();
    if (!item) return;
    this.plService.deleteItem(item.id).subscribe({
      next: () => {
        this.items.update(list => list.filter(x => x.id !== item.id));
        this.toDeleteItem.set(null);
        this.showToast('Asignación eliminada', 'success');
      },
      error: () => { this.toDeleteItem.set(null); this.showToast('Error al eliminar', 'error'); },
    });
  }

  formatCurrency(val: string | number): string {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(+val || 0);
  }

  showToast(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 5000);
  }

  closeToast(): void { clearTimeout(this.toastTimer); this.toast.set(null); }
}
