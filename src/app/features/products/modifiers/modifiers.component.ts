import { Component, inject, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators, FormArray, FormGroup } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, forkJoin, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import { ModifierService } from '../../../core/services/modifier.service';
import { Modifier } from '../../../core/models/modifier.model';

@Component({
  selector: 'app-modifiers',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule],
  templateUrl: './modifiers.component.html',
  styleUrl: './modifiers.component.scss',
})
export class ModifiersComponent implements OnInit, OnDestroy {
  private fb              = inject(FormBuilder);
  private modifierService = inject(ModifierService);

  modifiers     = signal<Modifier[]>([]);
  loading       = signal(true);
  currentPage   = signal(1);
  lastPage      = signal(1);
  total         = signal(0);
  perPage       = signal(20);
  filterText    = signal('');
  filterType    = signal('');

  showModal    = signal(false);
  editingId    = signal<number | null>(null);
  saving       = signal(false);
  togglingId   = signal<number | null>(null);
  toDelete     = signal<Modifier | null>(null);
  serverErrors = signal<Record<string, string[]>>({});

  toast = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  private toastTimer: any;

  pages = computed(() => {
    const last = this.lastPage(), current = this.currentPage(), delta = 2;
    const range: number[] = [];
    for (let i = Math.max(1, current - delta); i <= Math.min(last, current + delta); i++) range.push(i);
    return range;
  });
  from = computed(() => this.total() === 0 ? 0 : (this.currentPage() - 1) * this.perPage() + 1);
  to   = computed(() => Math.min(this.currentPage() * this.perPage(), this.total()));

  form = this.fb.group({
    name:           ['', Validators.required],
    selection_type: ['single', Validators.required],
    min_selection:  [0, [Validators.required, Validators.min(0)]],
    max_selection:  [1, [Validators.required, Validators.min(1)]],
    is_active:      [true],
    options:        this.fb.array([]),
  });

  get options(): FormArray { return this.form.get('options') as FormArray; }

  private search$ = new Subject<string>();
  private sub = new Subscription();

  ngOnInit(): void {
    this.sub.add(this.search$.pipe(debounceTime(400), distinctUntilChanged()).subscribe(() => this.search(1)));
    this.search(1);
  }

  ngOnDestroy(): void { this.sub.unsubscribe(); clearTimeout(this.toastTimer); }

  search(page = 1): void {
    this.loading.set(true);
    this.modifierService.search(
      { name: this.filterText() || undefined, selection_type: this.filterType() || undefined },
      page
    ).pipe(
      switchMap(res => {
        if (!res.data?.length) return of({ res, details: [] as Modifier[] });
        return forkJoin(res.data.map(m => this.modifierService.getById(m.id))).pipe(
          switchMap(details => of({ res, details }))
        );
      })
    ).subscribe({
      next: ({ res, details }) => {
        const enriched = res.data.map(m => {
          const full = details.find(d => d.id === m.id);
          return full ? { ...m, options: full.options } : m;
        });
        this.modifiers.set(enriched);
        this.currentPage.set(res.current_page);
        this.lastPage.set(res.last_page);
        this.total.set(res.total);
        this.perPage.set(res.per_page);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  onTextInput(val: string): void  { this.filterText.set(val); this.search$.next(val); }
  onTypeChange(val: string): void { this.filterType.set(val); this.search(1); }
  goToPage(page: number): void    { if (page >= 1 && page <= this.lastPage()) this.search(page); }

  openCreate(): void {
    this.editingId.set(null);
    this.serverErrors.set({});
    this.form.reset({ name: '', selection_type: 'single', min_selection: 0, max_selection: 1, is_active: true });
    this.form.get('min_selection')!.disable();
    this.form.get('max_selection')!.disable();
    this.options.clear();
    this.addOption();
    this.showModal.set(true);
  }

  openEdit(modifier: Modifier): void {
    this.editingId.set(modifier.id);
    this.serverErrors.set({});
    this.loading.set(true);
    this.modifierService.getById(modifier.id).subscribe(full => {
      this.form.patchValue({
        name: full.name, selection_type: full.selection_type,
        min_selection: full.min_selection, max_selection: full.max_selection,
        is_active: full.is_active,
      });
      if (full.selection_type === 'single') {
        this.form.get('min_selection')!.disable();
        this.form.get('max_selection')!.disable();
      } else {
        this.form.get('min_selection')!.enable();
        this.form.get('max_selection')!.enable();
      }
      this.options.clear();
      if (full.options?.length) {
        full.options.forEach(o => this.options.push(this.newOptionRow(o.name, +o.price)));
      } else {
        this.addOption();
      }
      this.loading.set(false);
      this.showModal.set(true);
    });
  }

  closeModal(): void { this.showModal.set(false); }

  newOptionRow(name = '', price = 0): FormGroup {
    return this.fb.group({
      name:  [name, Validators.required],
      price: [price, [Validators.required, Validators.min(0)]],
    });
  }

  onSelectionTypeChange(val: string): void {
    if (val === 'single') {
      this.form.get('min_selection')!.disable();
      this.form.get('max_selection')!.disable();
    } else {
      this.form.get('min_selection')!.enable();
      this.form.get('max_selection')!.enable();
    }
  }

  addOption(): void { this.options.push(this.newOptionRow()); }
  removeOption(i: number): void { if (this.options.length > 1) this.options.removeAt(i); }

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.serverErrors.set({});
    const raw  = this.form.getRawValue();
    const body = {
      ...raw,
      options: raw.options.map((o: any) => ({ name: o.name, price: +o.price })),
    };
    const id   = this.editingId();
    const req$ = id ? this.modifierService.update(id, body) : this.modifierService.create(body);
    req$.subscribe({
      next: () => {
        this.showModal.set(false);
        this.saving.set(false);
        this.showToast(id ? 'Modificador actualizado' : 'Modificador creado', 'success');
        this.search(this.currentPage());
      },
      error: err => {
        if (err?.status === 422 && err?.error?.errors) this.serverErrors.set(err.error.errors);
        else this.showToast('Error al guardar el modificador', 'error');
        this.saving.set(false);
      },
    });
  }

  fieldError(field: string): string | null {
    const e = this.serverErrors()[field];
    return e?.length ? e[0] : null;
  }

  toggleStatus(modifier: Modifier): void {
    this.togglingId.set(modifier.id);
    this.modifierService.toggleStatus(modifier.id).subscribe({
      next: updated => {
        const newStatus = updated?.is_active ?? !modifier.is_active;
        this.modifiers.update(list => list.map(x => x.id === modifier.id ? { ...x, is_active: newStatus } : x));
        this.togglingId.set(null);
      },
      error: () => this.togglingId.set(null),
    });
  }

  confirmDelete(modifier: Modifier): void { this.toDelete.set(modifier); }
  cancelDelete(): void                    { this.toDelete.set(null); }

  doDelete(): void {
    const modifier = this.toDelete();
    if (!modifier) return;
    this.modifierService.delete(modifier.id).subscribe({
      next: () => {
        this.modifiers.update(list => list.filter(x => x.id !== modifier.id));
        this.toDelete.set(null);
        this.showToast('Modificador eliminado', 'success');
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
}
