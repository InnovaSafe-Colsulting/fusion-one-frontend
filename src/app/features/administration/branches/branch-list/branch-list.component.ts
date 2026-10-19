import { Component, inject, signal, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { BranchService } from '../../../../core/services/branch.service';
import { Branch } from '../../../../core/models/branch.model';

@Component({
  selector: 'app-branch-list',
  standalone: true,
  imports: [],
  templateUrl: './branch-list.component.html',
  styleUrl: './branch-list.component.scss',
})
export class BranchListComponent implements OnInit {
  private branchService = inject(BranchService);
  private router        = inject(Router);

  branches        = signal<Branch[]>([]);
  loading         = signal(true);
  branchToDelete  = signal<Branch | null>(null);

  ngOnInit(): void { this.loadBranches(); }

  loadBranches(): void {
    this.loading.set(true);
    this.branchService.getBranches().subscribe(data => {
      this.branches.set(data);
      this.loading.set(false);
    });
  }

  toggleStatus(branch: Branch): void {
    this.branchService.toggleStatus(branch.id, !branch.is_active).subscribe(updated => {
      this.branches.update(list =>
        list.map(b => b.id === updated.id ? { ...b, is_active: updated.is_active } : b)
      );
    });
  }

  goCreate(): void              { this.router.navigate(['/administration/branches/new']); }
  goEdit(id: number): void      { this.router.navigate(['/administration/branches/edit', id]); }
  confirmDelete(b: Branch): void { this.branchToDelete.set(b); }
  cancelDelete(): void           { this.branchToDelete.set(null); }

  doDelete(): void {
    const b = this.branchToDelete();
    if (!b) return;
    this.branchService.deleteBranch(b.id).subscribe(() => {
      this.branches.update(list => list.filter(x => x.id !== b.id));
      this.branchToDelete.set(null);
    });
  }
}
