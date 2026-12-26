import { Component, inject, output, input, signal, OnInit, computed } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { BranchService } from '../../core/services/branch.service';
import { BranchStateService } from '../../core/services/branch-state.service';
import { Branch } from '../../core/models/branch.model';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [DatePipe, FormsModule],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.scss',
})
export class NavbarComponent implements OnInit {
  private authService   = inject(AuthService);
  private branchService = inject(BranchService);
  private branchState   = inject(BranchStateService);

  pageTitle    = input('Dashboard');
  pageSubtitle = input('Resumen general de tu negocio en tiempo real');
  toggleSidebar = output();

  private readonly ADMIN_ROLES = ['Administrator', 'Super Administrator'];
  isAdmin = computed(() => this.ADMIN_ROLES.includes(this.authService.currentUser()?.role ?? ''));

  today         = new Date();
  notifications = 5;
  branches      = this.branchState.branches;
  selectedBranch = this.branchState.selectedBranchId;

  ngOnInit(): void {
    this.branchService.getBranches().subscribe(data => {
      this.branchState.branches.set(data);
      if (data.length > 0 && !this.branchState.selectedBranchId()) {
        this.branchState.selectedBranchId.set(data[0].id);
      }
    });
  }

  logout(): void {
    this.authService.logout();
  }
}
