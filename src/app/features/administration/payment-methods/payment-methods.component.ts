import { Component, inject, signal, OnInit, computed, ElementRef, ViewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { PaymentMethodService } from '../../../core/services/payment-method.service';
import { PaymentMethod, PaymentMethodConfig, PaymentMethodType } from '../../../core/models/payment-method.model';

type Tab      = 'methods' | 'config';
type FormMode = 'create' | 'edit' | null;

@Component({
  selector: 'app-payment-methods',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './payment-methods.component.html',
  styleUrl: './payment-methods.component.scss',
})
export class PaymentMethodsComponent implements OnInit {
  @ViewChild('qrCanvas') qrCanvas!: ElementRef<HTMLCanvasElement>;

  private fb      = inject(FormBuilder);
  private service = inject(PaymentMethodService);

  activeTab = signal<Tab>('methods');

  // Tab 1 — CRUD
  methods      = signal<PaymentMethod[]>([]);
  types        = signal<PaymentMethodType[]>([]);
  loading      = signal(true);
  formMode     = signal<FormMode>(null);
  editingId    = signal<number | null>(null);
  saving       = signal(false);
  serverErrors = signal<Record<string, string[]>>({});
  toDelete     = signal<PaymentMethod | null>(null);

  form = this.fb.group({
    name:        ['', Validators.required],
    value:       [''],
    description: [''],
    is_active:   [true],
  });

  configRows = signal<{ key: string; value: string }[]>([]);

  // Tab 2 — Configuración
  configMethod    = signal<PaymentMethod | null>(null);
  loadingConfigId = signal<number | null>(null);
  savingConfig    = signal(false);
  showConfigModal = signal(false);
  showQr          = signal(false);
  qrDataUrl       = signal<string | null>(null);
  toDeleteCard    = signal<PaymentMethod | null>(null);
  configsMap      = signal<Record<number, PaymentMethodConfig[]>>({});

  configForms   = signal<Record<number, { key: string; value: string; is_active: boolean }>>({});
  newConfigRows  = signal<{ key: string; value: string; loading?: boolean }[]>([]);

  readonly CREDIT_PLATFORMS: { name: string; url: string }[] = [
    { name: 'PayU',           url: 'https://checkout.payulatam.com/ppp-web-gateway-payu/' },
    { name: 'Mercado Pago',   url: 'https://www.mercadopago.com.co/checkout/v1/redirect' },
    { name: 'Bold',           url: 'https://checkout.bold.co/' },
    { name: 'Wompi',          url: 'https://checkout.wompi.co/p/' },
    { name: 'ePayco',         url: 'https://checkout.epayco.co/' },
    { name: 'Kushki',         url: 'https://kushki.com/checkout/' },
    { name: 'Stripe',         url: 'https://checkout.stripe.com/' },
    { name: 'PayPal',         url: 'https://www.paypal.com/checkoutnow' },
    { name: 'Clip',           url: 'https://dashboard.clip.mx/checkout/' },
    { name: 'Conekta',        url: 'https://pay.conekta.com/' },
    { name: 'Otro',           url: '' },
  ];

  private readonly TYPE_KEYS: Record<string, { value: string; label: string }[]> = {
    cash:           [{ value: 'instructions', label: 'Instrucciones' }, { value: 'description', label: 'Descripción' }],
    card:           [{ value: 'card_number', label: 'Número de tarjeta' }, { value: 'card_name', label: 'Nombre en tarjeta' }, { value: 'bank', label: 'Banco' }],
    transfer:       [{ value: 'bank', label: 'Banco' }, { value: 'account_number', label: 'Número de cuenta' }, { value: 'account_name', label: 'Titular de cuenta' }, { value: 'routing_number', label: 'Número de enrutamiento' }, { value: 'swift', label: 'Código SWIFT' }],
    digital_wallet: [{ value: 'phone', label: 'Teléfono / Número' }, { value: 'account_name', label: 'Nombre de cuenta' }, { value: 'wallet_id', label: 'ID de billetera' }, { value: 'nit', label: 'NIT' }],
    gift_card:      [{ value: 'card_code', label: 'Código de tarjeta' }, { value: 'card_value', label: 'Valor de tarjeta' }, { value: 'card_pin', label: 'PIN de tarjeta' }],
    credit:         [{ value: 'credit_platform', label: 'Plataforma de pago' }, { value: 'payment_link', label: 'Link de pago' }],
  };

  keysForType(type: string): { value: string; label: string }[] {
    return this.TYPE_KEYS[type] ?? [{ value: 'description', label: 'Descripción' }];
  }

  ngOnInit(): void {
    forkJoin({ methods: this.service.getAll(), types: this.service.getTypes() }).subscribe(({ methods, types }) => {
      this.methods.set(methods);
      this.types.set(types);
      this.loading.set(false);
      this.loadAllConfigs(methods);
    });
  }

  private loadAllConfigs(methods: PaymentMethod[]): void {
    const map: Record<number, PaymentMethodConfig[]> = {};
    methods.forEach(m => {
      const rows: PaymentMethodConfig[] = [];
      if (m.value)       rows.push({ id: 0, key: 'value',       value: m.value,       is_active: true });
      if (m.description) rows.push({ id: 1, key: 'description', value: m.description, is_active: true });
      if (m.configuration) {
        Object.entries(m.configuration).forEach(([key, value], i) => {
          rows.push({ id: i + 2, key, value: value as string, is_active: true });
        });
      }
      map[m.id] = rows;
    });
    this.configsMap.set(map);
  }

  objectKeys = Object.keys as (obj: any) => string[];

  typeLabel(value: string): string {
    return this.types().find(t => t.value === value)?.label ?? value;
  }

  private readonly KEY_LABELS: Record<string, string> = {
    // General
    'phone':            'Teléfono / Número',
    'account_name':     'Nombre de cuenta',
    'account_number':   'Número de cuenta',
    'bank':             'Banco',
    'nit':              'NIT',
    'email':            'Correo electrónico',
    'description':      'Descripción',
    'instructions':     'Instrucciones',
    // Tarjeta
    'card_number':      'Número de tarjeta',
    'card_name':        'Nombre en tarjeta',
    'card_expiry':      'Fecha de vencimiento',
    // Billetera digital
    'wallet_id':        'ID de billetera',
    'wallet_name':      'Nombre de billetera',
    'qr_code':          'Código QR',
    // Transferencia
    'routing_number':   'Número de enrutamiento',
    'swift':            'Código SWIFT',
    'iban':             'IBAN',
    // Tarjeta regalo
    'card_value':       'Valor de tarjeta',
    'card_code':        'Código de tarjeta',
    'card_pin':         'PIN de tarjeta',
    // Crédito
    'credit_platform':  'Plataforma de pago',
    'payment_link':     'Link de pago',
  };

  keyLabel(key: string): string {
    return this.KEY_LABELS[key] ?? key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  }

  selectCreditPlatform(i: number, platformName: string): void {
    const platform = this.CREDIT_PLATFORMS.find(p => p.name === platformName);
    this.newConfigRows.update(rows => rows.map((r, idx) =>
      idx === i ? { ...r, key: 'credit_platform', value: platformName } : r
    ));
    // Auto-fill payment_link row if exists, otherwise add it
    const rows = this.newConfigRows();
    const linkIdx = rows.findIndex(r => r.key === 'payment_link');
    if (platform && platform.url) {
      if (linkIdx >= 0) {
        this.newConfigRows.update(rs => rs.map((r, idx) => idx === linkIdx ? { ...r, value: platform.url } : r));
      } else {
        this.newConfigRows.update(rs => [...rs, { key: 'payment_link', value: platform.url }]);
      }
    }
  }

  updateConfigPlatform(configId: number, platformName: string): void {
    const platform = this.CREDIT_PLATFORMS.find(p => p.name === platformName);
    this.configForms.update(f => ({ ...f, [configId]: { ...f[configId], value: platformName } }));
    // If there's a payment_link config, auto-fill it
    if (platform?.url) {
      const method = this.configMethod();
      const linkConfig = method?.configs?.find(c => c.key === 'payment_link');
      if (linkConfig) {
        this.configForms.update(f => ({ ...f, [linkConfig.id]: { ...f[linkConfig.id], value: platform.url } }));
      }
    }
  }

  selectedField  = signal<string>('');
  fieldValue     = signal<string | null>(null);
  loadingField   = signal(false);

  readonly FIELD_OPTIONS = [
    { value: 'name',          label: 'Nombre' },
    { value: 'value',         label: 'Valor' },
    { value: 'description',   label: 'Descripción' },
    { value: 'configuration', label: 'Configuración' },
  ];

  isDuplicateKey(index: number): boolean {
    const rows = this.newConfigRows();
    const key  = rows[index].key.trim();
    if (!key) return false;
    return rows.some((r, i) => i !== index && r.key.trim() === key);
  }

  hasDuplicateKeys(): boolean {
    const keys = this.newConfigRows().map(r => r.key.trim()).filter(k => k);
    return keys.length !== new Set(keys).size;
  }

  onFieldSelect(field: string): void {
    this.selectedField.set(field);
    this.fieldValue.set(null);
    const method = this.configMethod();
    if (!field || !method) return;
    this.loadingField.set(true);
    this.service.getFieldValue(method.id, field).subscribe({
      next: res => { this.fieldValue.set(res.value); this.loadingField.set(false); },
      error: ()  => { this.fieldValue.set(null); this.loadingField.set(false); },
    });
  }

  // ── Tab 1 ──────────────────────────────────────────────
  openCreate(): void {
    this.form.reset({ name: '', value: '', description: '', is_active: true });
    this.editingId.set(null);
    this.serverErrors.set({});
    this.configRows.set([]);
    this.formMode.set('create');
  }

  openEdit(m: PaymentMethod): void {
    this.form.patchValue({ name: m.name, value: m.value, description: m.description, is_active: m.is_active });
    this.editingId.set(m.id);
    this.serverErrors.set({});
    const rows = m.configuration ? Object.entries(m.configuration).map(([key, value]) => ({ key, value })) : [];
    this.configRows.set(rows);
    this.formMode.set('edit');
  }

  closeForm(): void { this.formMode.set(null); }

  addFormConfigRow(): void    { this.configRows.update(r => [...r, { key: '', value: '' }]); }
  removeFormConfigRow(i: number): void { this.configRows.update(r => r.filter((_, idx) => idx !== i)); }
  updateConfigRow(i: number, field: 'key' | 'value', val: string): void {
    this.configRows.update(r => r.map((row, idx) => idx === i ? { ...row, [field]: val } : row));
  }

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.serverErrors.set({});
    const body: any = this.form.getRawValue();
    const rows = this.configRows().filter(r => r.key.trim() && r.value.trim());
    if (rows.length) {
      body.config = rows.reduce((acc: any, r: any) => ({ ...acc, [r.key.trim()]: r.value.trim() }), {});
    }
    const id   = this.editingId();
    const req$ = id ? this.service.update(id, body) : this.service.create(body);

    req$.subscribe({
      next: saved => {
        this.methods.update(list =>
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

  toggleStatus(m: PaymentMethod): void {
    this.service.toggleStatus(m.id, !m.is_active).subscribe(updated => {
      this.methods.update(list => list.map(x => x.id === updated.id ? { ...x, is_active: updated.is_active } : x));
    });
  }

  confirmDelete(m: PaymentMethod): void  { this.toDelete.set(m); }
  cancelDelete(): void                   { this.toDelete.set(null); }

  doDelete(): void {
    const m = this.toDelete();
    if (!m) return;
    this.service.delete(m.id).subscribe(() => {
      this.methods.update(list => list.filter(x => x.id !== m.id));
      this.toDelete.set(null);
    });
  }

  // ── Tab 2 ──────────────────────────────────────────────
  openConfig(m: PaymentMethod): void {
    this.loadingConfigId.set(m.id);
    this.showQr.set(false);
    this.qrDataUrl.set(null);
    this.newConfigRows.set([{ key: '', value: '' }]);
    this.selectedField.set('');
    this.fieldValue.set(null);
    this.service.getById(m.id).subscribe(full => {
      this.configMethod.set(full);
      const forms: Record<number, { key: string; value: string; is_active: boolean }> = {};
      full.configs?.forEach(c => { forms[c.id] = { key: c.key, value: c.value, is_active: c.is_active }; });
      this.configForms.set(forms);
      this.loadingConfigId.set(null);
      this.showConfigModal.set(true);
    });
  }

  closeConfigModal(): void { this.showConfigModal.set(false); this.showQr.set(false); this.qrDataUrl.set(null); }

  addConfigRow(): void { this.newConfigRows.update(r => [...r, { key: '', value: '', loading: false }]); }

  onExtraFieldSelect(index: number, field: string): void {
    this.newConfigRows.update(rows => rows.map((r, i) => i === index ? { ...r, key: field, value: '', loading: !!field } : r));
    if (!field) return;
    const method = this.configMethod();
    if (!method) return;
    this.service.getFieldValue(method.id, field).subscribe({
      next: res => this.newConfigRows.update(rows => rows.map((r, i) => i === index ? { ...r, value: res.value, loading: false } : r)),
      error: ()  => this.newConfigRows.update(rows => rows.map((r, i) => i === index ? { ...r, value: '', loading: false } : r)),
    });
  }

  removeConfigRow(i: number): void {
    this.newConfigRows.update(rows => rows.filter((_, idx) => idx !== i));
  }

  updateNewRow(i: number, field: 'key' | 'value', val: string): void {
    this.newConfigRows.update(rows => rows.map((r, idx) => idx === i ? { ...r, [field]: val } : r));
  }

  saveNewConfigs(): void {
    const method = this.configMethod();
    if (!method) return;
    const rows = this.newConfigRows().filter(r => r.key && r.value);
    if (!rows.length) return;
    this.savingConfig.set(true);
    const reqs$ = rows.map(r => this.service.createConfig({ payment_method_id: method.id, key: r.key, value: r.value, is_active: true }));
    forkJoin(reqs$).subscribe({
      next: () => {
        this.savingConfig.set(false);
        this.showConfigModal.set(false);
        this.service.getConfigs(method.id).subscribe(configs => {
          this.configsMap.update(m => ({ ...m, [method.id]: configs }));
        });
      },
      error: () => this.savingConfig.set(false),
    });
  }

  updateConfigValue(id: number, value: string): void {
    this.configForms.update(f => ({ ...f, [id]: { ...f[id], value } }));
  }

  saveConfig(): void {
    const method = this.configMethod();
    if (!method?.configs?.length) return;
    this.savingConfig.set(true);
    const reqs$ = method.configs.map(c => {
      const f = this.configForms()[c.id];
      return this.service.updateConfig(c.id, { payment_method_id: method.id, key: f.key, value: f.value, is_active: f.is_active });
    });
    forkJoin(reqs$).subscribe({
      next: () => { this.savingConfig.set(false); this.showConfigModal.set(false); },
      error: () => this.savingConfig.set(false),
    });
  }

  async generateQr(): Promise<void> {
    const method = this.configMethod();
    if (!method) return;
    const configs = this.configsMap()[method.id] ?? method.configs ?? [];
    const text = configs.map(c => `${this.keyLabel(c.key)}: ${this.configForms()[c.id]?.value ?? c.value}`).join('\n');
    if (!text.trim()) return;
    const QRCode = (await import('qrcode')).default;
    const url = await QRCode.toDataURL(text, { width: 256, margin: 2 });
    this.qrDataUrl.set(url);
    this.showQr.set(true);
  }

  async shareWhatsapp(): Promise<void> {
    const method = this.configMethod();
    if (!method) return;

    // Ensure QR is generated
    if (!this.qrDataUrl()) await this.generateQr();
    const dataUrl = this.qrDataUrl();
    if (!dataUrl) return;

    // Convert data URL to Blob
    const res  = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], `${method.name}-qr.png`, { type: 'image/png' });

    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: method.name });
    } else {
      // Fallback: open WhatsApp with text only
      const configs = this.configsMap()[method.id] ?? method.configs ?? [];
      const text = configs.map(c => `${this.keyLabel(c.key)}: ${this.configForms()[c.id]?.value ?? c.value}`).join('\n');
      window.open(`https://wa.me/?text=${encodeURIComponent(method.name + '\n' + text)}`, '_blank');
    }
  }

  printQr(): void {
    const url = this.qrDataUrl();
    if (!url) return;
    const win = window.open('', '_blank')!;
    win.document.write(`<img src="${url}" style="width:256px"/>`);
    win.document.close();
    win.print();
  }

  confirmDeleteCard(m: PaymentMethod): void { this.toDeleteCard.set(m); }
  cancelDeleteCard(): void                  { this.toDeleteCard.set(null); }

  doDeleteCard(): void {
    const m = this.toDeleteCard();
    if (!m) return;
    this.service.delete(m.id).subscribe(() => {
      this.methods.update(list => list.filter(x => x.id !== m.id));
      this.toDeleteCard.set(null);
    });
  }
}
