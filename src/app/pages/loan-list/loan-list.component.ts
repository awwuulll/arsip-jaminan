import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatTableModule } from '@angular/material/table';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { LoanService } from '../../services/loan.service';
import { Loan } from '../../models';
import { errorMessage } from '../../utils/error-message';

@Component({
  selector: 'app-loan-list',
  imports: [CommonModule, RouterLink, MatTableModule, MatButtonModule, MatSnackBarModule],
  template: `
    <h2>Daftar Pinjaman</h2>
    <table mat-table [dataSource]="loans()" style="width: 100%; box-shadow: var(--mat-sys-level1)">
      <ng-container matColumnDef="cif">
        <th mat-header-cell *matHeaderCellDef>CIF</th>
        <td mat-cell *matCellDef="let l">{{ l.cif }}</td>
      </ng-container>
      <ng-container matColumnDef="numberLoan">
        <th mat-header-cell *matHeaderCellDef>No. Pinjaman</th>
        <td mat-cell *matCellDef="let l">{{ l.numberLoan }}</td>
      </ng-container>
      <ng-container matColumnDef="namaKreditur">
        <th mat-header-cell *matHeaderCellDef>Kreditur</th>
        <td mat-cell *matCellDef="let l">{{ l.namaKreditur }}</td>
      </ng-container>
      <ng-container matColumnDef="plafon">
        <th mat-header-cell *matHeaderCellDef>Plafon</th>
        <td mat-cell *matCellDef="let l">{{ l.plafon | currency: 'IDR' : 'symbol' : '1.0-0' }}</td>
      </ng-container>
      <ng-container matColumnDef="slotKode">
        <th mat-header-cell *matHeaderCellDef>Slot</th>
        <td mat-cell *matCellDef="let l">{{ l.slotKode }}</td>
      </ng-container>
      <ng-container matColumnDef="status">
        <th mat-header-cell *matHeaderCellDef>Status</th>
        <td mat-cell *matCellDef="let l">
          <span class="status" [class.lunas]="l.status === 'LUNAS'">{{ l.status }}</span>
        </td>
      </ng-container>
      <ng-container matColumnDef="aksi">
        <th mat-header-cell *matHeaderCellDef>Aksi</th>
        <td mat-cell *matCellDef="let l">
          <a mat-stroked-button [routerLink]="['/loans', l.id]">Detail</a>
          @if (l.status === 'AKTIF') {
            <button mat-button (click)="lunas(l)">Tandai Lunas</button>
          }
        </td>
      </ng-container>
      <tr mat-header-row *matHeaderRowDef="cols"></tr>
      <tr mat-row *matRowDef="let row; columns: cols"></tr>
    </table>
  `,
  styles: [
    `
      .status {
        color: var(--mat-sys-primary);
        font-weight: 600;
      }
      .status.lunas {
        color: var(--mat-sys-on-surface-variant);
      }
    `,
  ],
})
export class LoanListComponent implements OnInit {
  private loanSvc = inject(LoanService);
  private snack = inject(MatSnackBar);

  loans = signal<Loan[]>([]);
  cols = ['cif', 'numberLoan', 'namaKreditur', 'plafon', 'slotKode', 'status', 'aksi'];

  async ngOnInit() {
    await this.refresh();
  }

  async refresh() {
    this.loans.set(await this.loanSvc.getAll());
  }

  async lunas(l: Loan) {
    if (
      !confirm(`Tandai LUNAS untuk pinjaman ${l.numberLoan}? Slot ${l.slotKode} akan dikosongkan.`)
    )
      return;
    try {
      await this.loanSvc.markLunas(l.id!);
      this.snack.open('Pinjaman LUNAS. Slot dikosongkan.', 'OK', { duration: 3000 });
      await this.refresh();
    } catch (error) {
      this.snack.open(errorMessage(error), 'OK', { duration: 4000 });
    }
  }
}
