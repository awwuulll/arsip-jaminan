import { Component, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { FormsModule } from '@angular/forms';
import { SlotService } from '../../services/slot.service';
import { Slot } from '../../models';

@Component({
  selector: 'app-slot-grid',
  imports: [FormsModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2>Lokasi Penyimpanan</h2>

    <div class="add-bar">
      <mat-form-field
        ><mat-label>Laci baru</mat-label>
        <input matInput [(ngModel)]="newLaci" placeholder="A" aria-label="Nama Laci Baru" />
      </mat-form-field>
      <mat-form-field
        ><mat-label>Jumlah Rak</mat-label>
        <input matInput type="number" [(ngModel)]="newRakCount" aria-label="Jumlah Rak" />
      </mat-form-field>
      <button mat-raised-button color="primary" (click)="tambahLaci()">Tambah</button>
    </div>

    @for (laci of lacis(); track laci) {
      <div class="laci">
        <h3>Laci {{ laci }}</h3>
        <div class="rak-grid">
          @for (s of grouped()[laci]; track s.kode) {
            <div class="rak" [class.terisi]="s.status === 'TERISI'">
              <strong>{{ s.kode }}</strong>
              <small>{{ s.status === 'TERISI' ? s.cif : 'Kosong' }}</small>
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: [
    `
      .add-bar {
        display: flex;
        gap: 16px;
        align-items: center;
        margin-bottom: 16px;
      }
      .laci {
        margin-bottom: 24px;
      }
      .rak-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
        gap: 8px;
      }
      .rak {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        border: 2px solid var(--mat-sys-outline-variant);
        border-radius: 8px;
        padding: 12px;
        background: var(--mat-sys-surface-container);
        color: var(--mat-sys-on-surface);
        min-height: 70px;
      }
      .rak.terisi {
        background: var(--mat-sys-primary-container);
        border-color: var(--mat-sys-primary);
        color: var(--mat-sys-on-primary-container);
      }
    `,
  ],
})
export class SlotGridComponent implements OnInit {
  private slotSvc = inject(SlotService);
  grouped = signal<Record<string, Slot[]>>({});
  lacis = signal<string[]>([]);
  newLaci = 'A';
  newRakCount = 4;

  async ngOnInit() {
    await this.refresh();
  }

  async refresh() {
    const slots = await this.slotSvc.getAll();
    const g: Record<string, Slot[]> = {};
    slots.forEach((s) => (g[s.laci] ??= []).push(s));
    Object.values(g).forEach((arr) => arr.sort((a, b) => a.rak - b.rak));
    this.grouped.set(g);
    this.lacis.set(Object.keys(g).sort());
  }

  async tambahLaci() {
    if (!this.newLaci.trim()) return;
    await this.slotSvc.seed(this.newLaci.trim().toUpperCase(), Number(this.newRakCount) || 1);
    await this.refresh();
  }
}
