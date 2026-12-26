import { Component, inject, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators, FormArray, FormGroup } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, forkJoin, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError } from 'rxjs/operators';
import { ComboService } from '../../../core/services/combo.service';
import { ProductService, ActiveProduct } from '../../../core/services/product.service';
import { Combo } from '../../../core/models/combo.model';

@Component({
  selector: 'app-combos',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule],
  templateUrl: './combos.component.html',
  styleUrl: './combos.component.scss',
})
export class CombosComponent implements OnInit, OnDestroy {
  private fb           = inject(FormBuilder);
  private comboService = inject(ComboService);
  private productService = inject(ProductService);

  combos        = signal<Combo[]>([]);
  loading       = signal(true);
  currentPage   = signal(1);
  lastPage      = signal(1);
  total         = signal(0);
  perPage       = signal(20);
  filterText    = signal('');
  activeProducts = signal<ActiveProduct[]>([]);

  showModal     = signal(false);
  editingId     = signal<number | null>(null);
  saving        = signal(false);
  togglingId    = signal<number | null>(null);
  toDelete      = signal<Combo | null>(null);
  serverErrors  = signal<Record<string, string[]>>({});

  toast = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  private toastTimer: any;

  selectedFile   = signal<File | null>(null);
  fileError      = signal<string | null>(null);
  importing      = signal(false);
  importResult   = signal<any | null>(null);
  downloading    = signal(false);

  pages = computed(() => {
    const last = this.lastPage(), current = this.currentPage(), delta = 2;
    const range: number[] = [];
    for (let i = Math.max(1, current - delta); i <= Math.min(last, current + delta); i++) range.push(i);
    return range;
  });
  from = computed(() => this.total() === 0 ? 0 : (this.currentPage() - 1) * this.perPage() + 1);
  to   = computed(() => Math.min(this.currentPage() * this.perPage(), this.total()));

  form = this.fb.group({
    name:        ['', Validators.required],
    description: [''],
    price:       [0, [Validators.required, Validators.min(0)]],
    is_active:   [true],
    items:       this.fb.array([]),
  });

  get items(): FormArray { return this.form.get('items') as FormArray; }

  private search$ = new Subject<string>();
  private sub = new Subscription();

  ngOnInit(): void {
    this.productService.getActive().subscribe(list => this.activeProducts.set(list));
    this.sub.add(this.search$.pipe(debounceTime(400), distinctUntilChanged()).subscribe(() => this.search(1)));
    this.search(1);
  }

  ngOnDestroy(): void { this.sub.unsubscribe(); clearTimeout(this.toastTimer); }

  search(page = 1): void {
    this.loading.set(true);
    this.comboService.search(this.filterText() || undefined, page).pipe(
      switchMap(res => {
        if (!res.data?.length) return of({ res, details: [] as Combo[] });
        return forkJoin(res.data.map(c => this.comboService.getById(c.id).pipe(catchError(() => of(c))))).pipe(
          switchMap(details => of({ res, details }))
        );
      })
    ).subscribe({
      next: ({ res, details }) => {
        const enriched = res.data.map(c => {
          const full = details.find(d => d.id === c.id);
          return full ? { ...c, items: full.items } : c;
        });
        this.combos.set(enriched);
        this.currentPage.set(res.current_page);
        this.lastPage.set(res.last_page);
        this.total.set(res.total);
        this.perPage.set(res.per_page);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  onTextInput(val: string): void { this.filterText.set(val); this.search$.next(val); }
  goToPage(page: number): void { if (page >= 1 && page <= this.lastPage()) this.search(page); }

  openCreate(): void {
    this.editingId.set(null);
    this.serverErrors.set({});
    this.form.reset({ name: '', description: '', price: 0, is_active: true });
    this.items.clear();
    this.addItem();
    this.showModal.set(true);
  }

  openEdit(combo: Combo): void {
    this.editingId.set(combo.id);
    this.serverErrors.set({});
    this.loading.set(true);
    this.comboService.getById(combo.id).subscribe(full => {
      this.form.patchValue({ name: full.name, description: full.description ?? '', price: +full.price, is_active: full.is_active });
      this.items.clear();
      if (full.items?.length) {
        full.items.forEach(i => this.items.push(this.newItemRow(i.product_id, i.quantity)));
      } else {
        this.addItem();
      }
      this.loading.set(false);
      this.showModal.set(true);
    });
  }

  closeModal(): void { this.showModal.set(false); }

  newItemRow(product_id: number | null = null, quantity = 1): FormGroup {
    return this.fb.group({
      product_id: [product_id, Validators.required],
      quantity:   [quantity, [Validators.required, Validators.min(1)]],
    });
  }

  addItem(): void { this.items.push(this.newItemRow()); }
  removeItem(i: number): void { if (this.items.length > 1) this.items.removeAt(i); }

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.serverErrors.set({});
    const raw  = this.form.getRawValue();
    const body = {
      ...raw,
      items: raw.items.map((i: any) => ({ product_id: +i.product_id, quantity: +i.quantity })),
    };
    const id   = this.editingId();
    const req$ = id ? this.comboService.update(id, body) : this.comboService.create(body);
    req$.subscribe({
      next: saved => {
        this.combos.update(list => id ? list.map(x => x.id === id ? { ...x, ...saved } : x) : [...list, saved]);
        this.showModal.set(false);
        this.saving.set(false);
        this.showToast(id ? 'Combo actualizado' : 'Combo creado', 'success');
        this.search(this.currentPage());
      },
      error: err => {
        if (err?.status === 422 && err?.error?.errors) this.serverErrors.set(err.error.errors);
        else this.showToast(`Error al guardar el combo`, 'error');
        this.saving.set(false);
      },
    });
  }

  fieldError(field: string): string | null {
    const e = this.serverErrors()[field];
    return e?.length ? e[0] : null;
  }

  toggleStatus(combo: Combo): void {
    this.togglingId.set(combo.id);
    this.comboService.toggleStatus(combo.id).subscribe({
      next: updated => {
        const newStatus = updated?.is_active ?? !combo.is_active;
        this.combos.update(list => list.map(x => x.id === combo.id ? { ...x, is_active: newStatus } : x));
        this.togglingId.set(null);
      },
      error: () => this.togglingId.set(null),
    });
  }

  confirmDelete(combo: Combo): void { this.toDelete.set(combo); }
  cancelDelete(): void              { this.toDelete.set(null); }

  doDelete(): void {
    const combo = this.toDelete();
    if (!combo) return;
    this.comboService.delete(combo.id).subscribe({
      next: () => {
        this.combos.update(list => list.filter(x => x.id !== combo.id));
        this.toDelete.set(null);
        this.showToast('Combo eliminado', 'success');
      },
      error: () => { this.toDelete.set(null); this.showToast('Error al eliminar', 'error'); },
    });
  }

  showToast(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 5000);
  }

  closeToast(): void { clearTimeout(this.toastTimer); this.toast.set(null); }

  private validateFile(file: File): string | null {
    const allowed = ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel', 'text/csv'];
    const validExt = file.name.endsWith('.xlsx') || file.name.endsWith('.xls') || file.name.endsWith('.csv');
    if (!allowed.includes(file.type) && !validExt) return 'Solo se permiten archivos .xlsx, .xls o .csv';
    if (file.size > 5 * 1024 * 1024) return 'El archivo no debe superar 5MB';
    return null;
  }

  onFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const err = this.validateFile(file);
    this.fileError.set(err);
    this.selectedFile.set(err ? null : file);
    this.importResult.set(null);
  }

  clearFile(): void {
    this.selectedFile.set(null);
    this.fileError.set(null);
    this.importResult.set(null);
    const el = document.getElementById('combo-file-input') as HTMLInputElement;
    if (el) el.value = '';
  }

  submitImport(): void {
    const file = this.selectedFile();
    if (!file) return;
    this.importing.set(true);
    this.comboService.bulkImport(file).subscribe({
      next: result => {
        this.importResult.set(result);
        this.importing.set(false);
        if (result.errors_count === 0) this.clearFile();
        if (result.created > 0) this.search(1);
        const msg = `${result.created} creados${ result.errors_count ? `, ${result.errors_count} con errores` : '' }`;
        this.showToast(msg, result.errors_count > 0 ? 'error' : 'success');
      },
      error: err => {
        this.importing.set(false);
        this.showToast(err?.error?.message ?? 'Error al importar', 'error');
      },
    });
  }

  downloadTemplate(): void {
    this.downloading.set(true);
    this.comboService.downloadTemplate().subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'plantilla_combos.xlsx'; a.click();
        URL.revokeObjectURL(url);
        this.downloading.set(false);
      },
      error: () => { this.downloading.set(false); this.showToast('Error al descargar plantilla', 'error'); },
    });
  }
}
