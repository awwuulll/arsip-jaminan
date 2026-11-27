import { Component, OnInit, signal } from '@angular/core';
import { db } from '../../db/app.db';

@Component({
  selector: 'app-dashboard',
  template: `
    <h2>Dashboard</h2>
    <div class="cards">
      <div class="card">
        <h4>Total CIF</h4>
        <p>{{ stats().cif }}</p>
      </div>
      <div class="card">
        <h4>Pinjaman Aktif</h4>
        <p>{{ stats().aktif }}</p>
      </div>
      <div class="card">
        <h4>Pinjaman Lunas</h4>
        <p>{{ stats().lunas }}</p>
      </div>
      <div class="card">
        <h4>Slot Terpakai</h4>
        <p>{{ stats().terpakai }}</p>
      </div>
      <div class="card">
        <h4>Slot Kosong</h4>
        <p>{{ stats().kosong }}</p>
      </div>
    </div>
  `,
  styles: [
    `
      .cards {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: 16px;
      }
      .card {
        background: var(--mat-sys-surface-container);
        color: var(--mat-sys-on-surface);
        border-radius: 12px;
        padding: 20px;
        box-shadow: var(--mat-sys-level1);
      }
      .card h4 {
        margin: 0 0 8px;
        color: var(--mat-sys-on-surface-variant);
        font-weight: 500;
      }
      .card p {
        margin: 0;
        font-size: 32px;
        font-weight: 700;
        color: var(--mat-sys-primary);
      }
    `,
  ],
})
export class DashboardComponent implements OnInit {
  stats = signal({ cif: 0, aktif: 0, lunas: 0, terpakai: 0, kosong: 0 });

  async ngOnInit() {
    this.stats.set({
      cif: await db.cif.count(),
      aktif: await db.loans.where('status').equals('AKTIF').count(),
      lunas: await db.loans.where('status').equals('LUNAS').count(),
      terpakai: await db.slots.where('status').equals('TERISI').count(),
      kosong: await db.slots.where('status').equals('KOSONG').count(),
    });
  }
}
