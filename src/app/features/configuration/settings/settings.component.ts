import { Component, inject, signal, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { CompanyService } from '../../../core/services/company.service';
import { FiscalDataService } from '../../../core/services/fiscal-data.service';
import { CityService } from '../../../core/services/city.service';
import { City } from '../../../core/models/city.model';
import { FiscalData } from '../../../core/models/fiscal-data.model';
import { Tenant, CompanyUser } from '../../../core/models/company.model';
import { ShiftAssignmentsTabComponent } from './tabs/shift-assignments-tab/shift-assignments-tab.component';

type Status = 'idle' | 'saving' | 'success' | 'error';
type SettingsTab = 'general' | 'fiscal' | 'assignments';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [ReactiveFormsModule, ShiftAssignmentsTabComponent],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent implements OnInit {
  private fb              = inject(FormBuilder);
  private companyService  = inject(CompanyService);
  private fiscalService   = inject(FiscalDataService);
  private cityService     = inject(CityService);

  activeTab     = signal<SettingsTab>('general');
  loading       = signal(true);
  cities        = signal<City[]>([]);
  logoUrl       = signal<string | null>(null);
  logoPreview   = signal<string | null>(null);
  logoFile      = signal<File | null>(null);
  confirmDelete = signal(false);

  contactForm  = this.fb.group({
    first_name: [''],
    last_name:  [''],
    email:      ['', Validators.email],
    cellphone:  [''],
  });

  hasFiscalData  = signal(false);
  showFiscalForm = signal(false);
  contactStatus  = signal<Status>('idle');
  contactUser   = signal<CompanyUser | null>(null);
  generalStatus = signal<Status>('idle');
  fiscalStatus  = signal<Status>('idle');
  logoStatus    = signal<Status>('idle');

  generalForm = this.fb.group({
    name:             [''],
    commercial_name:  [''],
    legal_name:       [''],
    email:            ['', Validators.email],
    phone:            [''],
    address:          [''],
    neighboarhood:    [''],
    timezone:         [''],
    city_id:          [null as number | null],
  });

  fiscalForm = this.fb.group({
    tax_id:             [''],
    verification_digit: [''],
    tax_regime:         [''],
    fiscal_address:     [''],
  });

  ngOnInit(): void {
    forkJoin({
      company: this.companyService.getCompany(),
      fiscal:  this.fiscalService.getFiscalData(),
      cities:  this.cityService.getCities(),
    }).subscribe({
      next: ({ company, fiscal, cities }) => {
        this.cities.set(cities);

        if (company?.tenant) {
          const t = company.tenant;
          this.generalForm.patchValue({
            name:            t.name,
            commercial_name: t.commercial_name,
            legal_name:      t.legal_name,
            email:           t.email,
            phone:           t.phone,
            address:         t.address,
            neighboarhood:   t.neighboarhood,
            timezone:        t.timezone,
            city_id:         t.city_id,
          });
          this.logoUrl.set(t.logo);
        }

        if (company?.user) {
          this.contactUser.set(company.user);
          this.contactForm.patchValue({
            first_name: company.user.first_name,
            last_name:  company.user.last_name,
            email:      company.user.email,
            cellphone:  company.user.cellphone,
          });
        }

        if (fiscal?.tax_id) {
          this.hasFiscalData.set(true);
          this.fiscalForm.patchValue({
            tax_id:             fiscal.tax_id,
            verification_digit: fiscal.verification_digit,
            tax_regime:         fiscal.tax_regime,
            fiscal_address:     fiscal.fiscal_address,
          });
        }

        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  setTab(tab: SettingsTab): void {
    this.activeTab.set(tab);
  }

  // ── Logo ──────────────────────────────────────────────
  onFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.logoFile.set(file);
    const reader = new FileReader();
    reader.onload = e => this.logoPreview.set(e.target?.result as string);
    reader.readAsDataURL(file);
  }

  saveLogo(): void {
    const file = this.logoFile();
    if (!file) return;
    this.logoStatus.set('saving');
    this.companyService.uploadLogo(file).subscribe({
      next: res => {
        this.logoUrl.set(res.logo);
        this.logoPreview.set(null);
        this.logoFile.set(null);
        this.logoStatus.set('success');
        setTimeout(() => this.logoStatus.set('idle'), 3000);
      },
      error: err => {
        console.error('[Logo] error:', err);
        this.logoStatus.set('error');
        setTimeout(() => this.logoStatus.set('idle'), 3000);
      },
    });
  }

  deleteLogo(): void {
    this.logoStatus.set('saving');
    this.companyService.deleteLogo().subscribe({
      next: () => {
        this.logoUrl.set(null);
        this.logoPreview.set(null);
        this.logoFile.set(null);
        this.confirmDelete.set(false);
        this.logoStatus.set('idle');
      },
      error: () => {
        this.logoStatus.set('error');
        setTimeout(() => this.logoStatus.set('idle'), 3000);
      },
    });
  }

  // ── General ───────────────────────────────────────────
  saveGeneral(): void {
    if (this.generalForm.invalid) return;
    this.generalStatus.set('saving');
    this.companyService.updateCompany(this.generalForm.value as Partial<Tenant>).subscribe({
      next: () => {
        this.generalStatus.set('success');
        setTimeout(() => this.generalStatus.set('idle'), 3000);
      },
      error: () => {
        this.generalStatus.set('error');
        setTimeout(() => this.generalStatus.set('idle'), 3000);
      },
    });
  }

  saveContact(): void {
    if (this.contactForm.invalid) return;
    this.contactStatus.set('saving');
    this.companyService.updateCompany(this.contactForm.value as any).subscribe({
      next: () => {
        this.contactStatus.set('success');
        setTimeout(() => this.contactStatus.set('idle'), 3000);
      },
      error: () => {
        this.contactStatus.set('error');
        setTimeout(() => this.contactStatus.set('idle'), 3000);
      },
    });
  }

  // ── Fiscal ────────────────────────────────────────────
  saveFiscal(): void {
    this.fiscalStatus.set('saving');
    const body = this.fiscalForm.value as Partial<FiscalData>;
    const req$ = this.hasFiscalData()
      ? this.fiscalService.updateFiscalData(body)
      : this.fiscalService.createFiscalData(body);
    req$.subscribe({
      next: () => {
        this.hasFiscalData.set(true);
        this.fiscalStatus.set('success');
        setTimeout(() => this.fiscalStatus.set('idle'), 3000);
      },
      error: () => {
        this.fiscalStatus.set('error');
        setTimeout(() => this.fiscalStatus.set('idle'), 3000);
      },
    });
  }

  deleteFiscal(): void {
    this.fiscalStatus.set('saving');
    this.fiscalService.deleteFiscalData().subscribe({
      next: () => {
        this.fiscalForm.reset();
        this.hasFiscalData.set(false);
        this.showFiscalForm.set(false);
        this.fiscalStatus.set('idle');
      },
      error: () => {
        this.fiscalStatus.set('error');
        setTimeout(() => this.fiscalStatus.set('idle'), 3000);
      },
    });
  }
}
