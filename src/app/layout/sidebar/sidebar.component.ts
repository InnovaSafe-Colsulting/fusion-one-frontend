import { Component, inject, signal, input, output, OnInit, computed } from '@angular/core';
import { RouterLink, Router, NavigationEnd } from '@angular/router';
import { SLUG_ROUTE_MAP, SLUG_ICON_MAP } from './nav-items';
import { MenuService } from '../../core/services/menu.service';
import { MenuItem, MenuItemChild } from '../../core/models/menu.models';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
})
export class SidebarComponent implements OnInit {
  private menuService = inject(MenuService);
  private router      = inject(Router);
  private authService = inject(AuthService);

  private readonly ADMIN_ROLES = ['Administrator', 'Super Administrator'];
  isAdmin = computed(() => this.ADMIN_ROLES.includes(this.authService.currentUser()?.role ?? ''));

  collapsed = input(false);
  closeSidebar = output();

  navItems = signal<MenuItem[]>([]);
  expandedItem  = signal<number | null>(null);
  expandedGroup = signal<number | null>(null);
  activeSlug    = signal<string | null>(null);

  private readonly HIDDEN_SLUGS = new Set(['billing', 'taxes', 'numbering', 'currencies', 'pos-settings', 'pos-config', 'recipes', 'adjustments', 'transfers', 'entries', 'exits', 'average-cost', 'table-open', 'table-change', 'table-merge', 'table-split', 'table-status', 'order-products', 'order-observations', 'order-modifiers', 'order-tickets', 'order-statuses', 'order-history', 'payment-cash', 'payment-card', 'payment-transfer', 'payment-qr', 'payment-mixed', 'employees', 'waiters', 'cashiers', 'bartenders', 'cooks', 'shifts', 'schedules', 'commissions', 'performance', 'kitchen-dishes', 'kitchen-preparations', 'kitchen-orders', 'kitchen-display', 'kds', 'recipes-kitchen', 'dishes', 'preparations', 'kitchen-pending', 'kitchen-preparing', 'kitchen-ready', 'kitchen-delivered', 'kitchen-times', 'kitchen-history', 'production', 'cash-open', 'cash-close', 'cash-count', 'cash-withdrawals', 'cash-income', 'cash-movements', 'cash-differences', 'cash-history', 'purchases']);

  private filterMenu(items: MenuItem[]): MenuItem[] {
    return items
      .filter(item => !this.HIDDEN_SLUGS.has(item.slug))
      .map(item => {
        const filteredChildren = item.children
          ?.filter(c => !this.HIDDEN_SLUGS.has(c.slug))
          .map(c => ({
            ...c,
            children: c.children?.filter(sc => !this.HIDDEN_SLUGS.has(sc.slug)),
          }))
          .filter(c => !this.HIDDEN_SLUGS.has(c.slug));
        return {
          ...item,
          children: filteredChildren?.length ? filteredChildren : [],
        };
      });
  }

  ngOnInit(): void {
    this.menuService.getMenu().subscribe({
      next: items => this.navItems.set(this.filterMenu(items)),
      error: ()   => this.navItems.set([]),
    });

    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd)
    ).subscribe((e: any) => {
      this.syncActiveSlug(e.urlAfterRedirects);
    });

    this.syncActiveSlug(this.router.url);
  }

  private syncActiveSlug(url: string): void {
    const path = url.split('?')[0];
    const match = Object.entries(SLUG_ROUTE_MAP).find(([, route]) => route === path);
    this.activeSlug.set(match ? match[0] : null);
  }

  toggleItem(id: number): void {
    this.expandedItem.update(v => v === id ? null : id);
  }

  selectSlug(slug: string): void {
    this.activeSlug.set(slug);
    this.closeSidebar.emit();
  }

  hasChildren(item: MenuItem | MenuItemChild): boolean {
    return !!item.children?.length;
  }

  getRoute(slug: string): string {
    return SLUG_ROUTE_MAP[slug] ?? '/dashboard';
  }

  getIcon(slug: string): string {
    return SLUG_ICON_MAP[slug] ?? '📄';
  }

  formatName(name: string): string {
    return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
  }

  isActive(slug: string): boolean {
    return this.activeSlug() === slug;
  }
}
