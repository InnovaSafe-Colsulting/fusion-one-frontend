import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CurrencyService } from '../../../core/services/currency.service';
import { Currency, CurrencyRate, CurrencyType } from '../../../core/models/currency.model';

type Tab = 'currencies' | 'conversion' | 'rates';
type FormMode = 'create' | 'edit' | null;

@Component({
  selector: 'app-currencies',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './currencies.component.html',
  styleUrl: './currencies.component.scss',
})
export class CurrenciesComponent implements OnInit {
  private fb      = inject(FormBuilder);
  private service = inject(CurrencyService);

  activeTab = signal<Tab>('currencies');

  // ── Tab 1 ──────────────────────────────────────────────
  currencies   = signal<Currency[]>([]);
  loading      = signal(true);
  formMode     = signal<FormMode>(null);
  editingId    = signal<number | null>(null);
  saving       = signal(false);
  serverErrors = signal<Record<string, string[]>>({});
  toDelete     = signal<Currency | null>(null);
  togglingId   = signal<number | null>(null);

  form = this.fb.group({
    name:      ['', Validators.required],
    symbol:    ['', Validators.required],
    code:      ['', Validators.required],
    is_active: [true],
  });

  // ── Tab 2 — Conversión ─────────────────────────────────
  types          = signal<CurrencyType[]>([]);
  loadingTypes   = signal(false);
  fromCurrencyId = signal<number | null>(null);

  filteredRates = computed(() => {
    const from = this.fromCurrencyId();
    if (!from) return this.rates();
    return this.rates().filter(r => r.currency_id === from);
  });

  selectedCurrency = computed(() =>
    this.types().find(t => t.id === this.fromCurrencyId()) ?? null
  );

  // ── Tab 3 — Configuración tasa ─────────────────────────
  rates        = signal<CurrencyRate[]>([]);
  loadingRates = signal(false);
  savingRate   = signal(false);
  toDeleteRate = signal<CurrencyRate | null>(null);

  rateForm = this.fb.group({
    currency_id:         [null as number | null, Validators.required],
    rate:                [null as number | null, [Validators.required, Validators.min(0.000001)]],
    value_from_currency: [null as number | null, Validators.required],
    value_to_currency:   [null as number | null, Validators.required],
    is_active:           [true],
  });

  ngOnInit(): void {
    this.service.getAll().subscribe(list => {
      this.currencies.set(list);
      this.loading.set(false);
    });
    this.loadTypes();
    this.loadRates();
  }

  private loadTypes(): void {
    this.loadingTypes.set(true);
    this.service.getTypes().subscribe({
      next: types => { this.types.set(types); this.loadingTypes.set(false); },
      error: ()    => this.loadingTypes.set(false),
    });
  }

  private loadRates(): void {
    this.loadingRates.set(true);
    this.service.getRates().subscribe({
      next: rates => { this.rates.set(rates); this.loadingRates.set(false); },
      error: ()   => this.loadingRates.set(false),
    });
  }

  // ── Tab 1 helpers ──────────────────────────────────────
  openCreate(): void {
    this.form.reset({ name: '', symbol: '', code: '', is_active: true });
    this.editingId.set(null);
    this.serverErrors.set({});
    this.formMode.set('create');
  }

  openEdit(c: Currency): void {
    this.form.patchValue(c);
    this.editingId.set(c.id);
    this.serverErrors.set({});
    this.formMode.set('edit');
  }

  closeForm(): void { this.formMode.set(null); }

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.serverErrors.set({});
    const body = this.form.getRawValue() as Partial<Currency>;
    const id   = this.editingId();
    const req$ = id ? this.service.update(id, body) : this.service.create(body);

    req$.subscribe({
      next: saved => {
        this.currencies.update(list =>
          id ? list.map(x => x.id === id ? { ...x, ...saved } : x) : [...list, saved]
        );
        this.formMode.set(null);
        this.saving.set(false);
      },
      error: err => {
        if (err?.status === 422 && err?.error?.errors) this.serverErrors.set(err.error.errors);
        this.saving.set(false);
      },
    });
  }

  fieldError(field: string): string | null {
    const e = this.serverErrors()[field];
    return e?.length ? e[0] : null;
  }

  toggleStatus(c: Currency): void {
    this.togglingId.set(c.id);
    this.service.toggleStatus(c.id).subscribe(updated => {
      this.currencies.update(list => list.map(x => x.id === updated.id ? { ...x, is_active: updated.is_active } : x));
      this.togglingId.set(null);
    });
  }

  setDefault(c: Currency): void {
    this.service.setDefault(c.id).subscribe(() => {
      this.currencies.update(list => list.map(x => ({ ...x, selected: x.id === c.id })));
    });
  }

  confirmDelete(c: Currency): void  { this.toDelete.set(c); }
  cancelDelete(): void               { this.toDelete.set(null); }

  doDelete(): void {
    const c = this.toDelete();
    if (!c) return;
    this.service.delete(c.id).subscribe(() => {
      this.currencies.update(list => list.filter(x => x.id !== c.id));
      this.toDelete.set(null);
    });
  }

  // ── Tab 2 helpers ──────────────────────────────────────
  setFrom(id: string): void { this.fromCurrencyId.set(id ? +id : null); }

  // ── Tab 3 helpers ──────────────────────────────────────
  saveRate(): void {
    if (this.rateForm.invalid) return;
    this.savingRate.set(true);
    const { currency_id, rate, value_from_currency, value_to_currency, is_active } = this.rateForm.getRawValue();
    this.service.saveRate({ currency_id: currency_id!, rate: rate!, value_from_currency: value_from_currency!, value_to_currency: value_to_currency!, is_active: is_active ?? true }).subscribe({
      next: saved => {
        this.rates.update(list => {
          const exists = list.findIndex(r => r.id === saved.id);
          return exists >= 0 ? list.map((r, i) => i === exists ? saved : r) : [...list, saved];
        });
        this.rateForm.reset({ is_active: true });
        this.savingRate.set(false);
      },
      error: () => this.savingRate.set(false),
    });
  }

  confirmDeleteRate(r: CurrencyRate): void { this.toDeleteRate.set(r); }
  cancelDeleteRate(): void                  { this.toDeleteRate.set(null); }

  doDeleteRate(): void {
    const r = this.toDeleteRate();
    if (!r) return;
    this.service.deleteRate(r.id).subscribe(() => {
      this.rates.update(list => list.filter(x => x.id !== r.id));
      this.toDeleteRate.set(null);
    });
  }

  rateLabel(r: CurrencyRate): string {
    const c = this.types().find(t => t.id === r.currency_id);
    return `${c?.code ?? r.currency_id} — tasa ${r.rate}`;
  }
}
