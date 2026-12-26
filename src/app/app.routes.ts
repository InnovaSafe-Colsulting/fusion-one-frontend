import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';
import { resetPasswordGuard } from './core/guards/reset-password.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'auth/login', pathMatch: 'full' },
  {
    path: 'auth',
    children: [
      {
        path: 'login',
        canActivate: [guestGuard],
        loadComponent: () =>
          import('./features/auth/login/login.component').then(m => m.LoginComponent),
      },
      {
        path: 'mfa-email',
        canActivate: [guestGuard],
        loadComponent: () =>
          import('./features/auth/mfa-email/mfa-email.component').then(m => m.MfaEmailComponent),
      },
      {
        path: 'verify-mfa',
        canActivate: [guestGuard],
        loadComponent: () =>
          import('./features/auth/verify-mfa/verify-mfa.component').then(m => m.VerifyMfaComponent),
      },
      {
        path: 'reset-password',
        canActivate: [resetPasswordGuard],
        loadComponent: () =>
          import('./features/auth/reset-password/reset-password.component').then(m => m.ResetPasswordComponent),
      },
    ],
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./layout/main-layout/main-layout.component').then(m => m.MainLayoutComponent),
    children: [
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent),
      },
      {
        path: 'administration/currencies',
        loadComponent: () =>
          import('./features/administration/currencies/currencies.component').then(m => m.CurrenciesComponent),
      },
      {
        path: 'administration/payment-methods',
        loadComponent: () =>
          import('./features/administration/payment-methods/payment-methods.component').then(m => m.PaymentMethodsComponent),
      },
      {
        path: 'administration/permissions',
        loadComponent: () =>
          import('./features/administration/permissions/permissions.component').then(m => m.PermissionsComponent),
      },
      {
        path: 'administration/roles',
        loadComponent: () =>
          import('./features/administration/roles/role-list/role-list.component').then(m => m.RoleListComponent),
      },
      {
        path: 'administration/roles/new',
        loadComponent: () =>
          import('./features/administration/roles/role-form/role-form.component').then(m => m.RoleFormComponent),
      },
      {
        path: 'administration/roles/edit/:id',
        loadComponent: () =>
          import('./features/administration/roles/role-form/role-form.component').then(m => m.RoleFormComponent),
      },
      {
        path: 'administration/users',
        loadComponent: () =>
          import('./features/administration/users/user-list/user-list.component').then(m => m.UserListComponent),
      },
      {
        path: 'administration/users/new',
        loadComponent: () =>
          import('./features/administration/users/user-form/user-form.component').then(m => m.UserFormComponent),
      },
      {
        path: 'administration/users/edit/:id',
        loadComponent: () =>
          import('./features/administration/users/user-form/user-form.component').then(m => m.UserFormComponent),
      },
      {
        path: 'administration/branches',
        loadComponent: () =>
          import('./features/administration/branches/branch-list/branch-list.component').then(m => m.BranchListComponent),
      },
      {
        path: 'administration/branches/new',
        loadComponent: () =>
          import('./features/administration/branches/branch-form/branch-form.component').then(m => m.BranchFormComponent),
      },
      {
        path: 'administration/branches/edit/:id',
        loadComponent: () =>
          import('./features/administration/branches/branch-form/branch-form.component').then(m => m.BranchFormComponent),
      },
      {
        path: 'administration/company/general',
        loadComponent: () =>
          import('./features/administration/company/company.component').then(m => m.CompanyComponent),
      },
      {
        path: 'administration/fiscal-data',
        loadComponent: () =>
          import('./features/administration/fiscal-data/fiscal-data.component').then(m => m.FiscalDataComponent),
      },
      {
        path: 'configuration/settings',
        loadComponent: () =>
          import('./features/configuration/settings/settings.component').then(m => m.SettingsComponent),
      },
      {
        path: 'configuration',
        redirectTo: 'configuration/settings',
        pathMatch: 'full',
      },
      {
        path: 'products/categories',
        loadComponent: () =>
          import('./features/products/categories/categories.component').then(m => m.CategoriesComponent),
      },
      {
        path: 'products/product-types',
        loadComponent: () =>
          import('./features/products/product-types/product-types.component').then(m => m.ProductTypesComponent),
      },
      {
        path: 'products/price-lists',
        loadComponent: () =>
          import('./features/products/price-lists/price-lists.component').then(m => m.PriceListsComponent),
      },
      {
        path: 'products/variants',
        loadComponent: () =>
          import('./features/products/variants/variants.component').then(m => m.VariantsComponent),
      },
      {
        path: 'products/promotions',
        loadComponent: () =>
          import('./features/products/promotions/promotions.component').then(m => m.PromotionsComponent),
      },
      {
        path: 'products/modifiers',
        loadComponent: () =>
          import('./features/products/modifiers/modifiers.component').then(m => m.ModifiersComponent),
      },
      {
        path: 'products/combos',
        loadComponent: () =>
          import('./features/products/combos/combos.component').then(m => m.CombosComponent),
      },
      {
        path: 'products/ingredients',
        loadComponent: () =>
          import('./features/products/ingredients/ingredients.component').then(m => m.IngredientsComponent),
      },
      {
        path: 'inventory/warehouses',
        loadComponent: () =>
          import('./features/inventory/warehouses/warehouses.component').then(m => m.WarehousesComponent),
      },
      {
        path: 'inventory/movements',
        loadComponent: () =>
          import('./features/inventory/movements/movements.component').then(m => m.MovementsComponent),
      },
      {
        path: 'inventory/physical-counts',
        loadComponent: () =>
          import('./features/inventory/physical-counts/physical-counts.component').then(m => m.PhysicalCountsComponent),
      },
      {
        path: 'inventory/kardex',
        loadComponent: () =>
          import('./features/inventory/kardex/kardex.component').then(m => m.KardexComponent),
      },
      {
        path: 'inventory/expirations',
        loadComponent: () =>
          import('./features/inventory/expirations/expirations.component').then(m => m.ExpirationsComponent),
      },
      {
        path: 'products',
        loadComponent: () =>
          import('./features/products/product-list/product-list.component').then(m => m.ProductListComponent),
      },
      {
        path: 'products/new',
        loadComponent: () =>
          import('./features/products/product-form/product-form.component').then(m => m.ProductFormComponent),
      },
      {
        path: 'products/edit/:id',
        loadComponent: () =>
          import('./features/products/product-form/product-form.component').then(m => m.ProductFormComponent),
      },
      {
        path: 'sales/tables',
        loadComponent: () =>
          import('./features/sales/tables/tables.component').then(m => m.TablesComponent),
      },
      {
        path: 'sales/orders',
        loadComponent: () =>
          import('./features/sales/orders/orders.component').then(m => m.OrdersComponent),
      },
      {
        path: 'sales/discounts',
        loadComponent: () =>
          import('./features/sales/discounts/discounts.component').then(m => m.DiscountsComponent),
      },
      {
        path: 'staff',
        loadComponent: () =>
          import('./features/staff/staff.component').then(m => m.StaffComponent),
      },
      {
        path: 'sales/payments',
        loadComponent: () =>
          import('./features/sales/payments/payments.component').then(m => m.PaymentsComponent),
      },
      {
        path: 'sales/tips',
        loadComponent: () =>
          import('./features/sales/tips/tips.component').then(m => m.TipsComponent),
      },
      {
        path: 'cash',
        loadComponent: () =>
          import('./features/cash/cash.component').then(m => m.CashComponent),
      },
      {
        path: 'kitchen',
        loadComponent: () =>
          import('./features/kitchen/kitchen.component').then(m => m.KitchenComponent),
      },
    ],
  },
  { path: '**', redirectTo: 'auth/login' },
];
