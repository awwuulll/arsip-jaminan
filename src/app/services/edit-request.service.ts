import { Injectable, signal } from '@angular/core';
import { db } from '../db/app.db';
import {
  EditChangeItem,
  EditJaminanSnapshot,
  EditLoanSnapshot,
  EditRequest,
} from '../models';

export interface SubmitEditForApprovalInput {
  loanId: number;
  requestedBy: string;
  requestedByName: string;
  before: EditLoanSnapshot;
  after: EditLoanSnapshot;
  reason?: string;
}

function formatRupiah(amount: number): string {
  try {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `Rp${amount}`;
  }
}

function formatDateId(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return iso.slice(0, 10);
  }
}

function formatJaminan(j: EditJaminanSnapshot): string {
  return `${j.jenis} · ${j.nama} · No. ${j.nomor} · ${formatDateId(j.tanggalSk)} · ${j.jenisBerkas}`;
}

export function computeLoanDiff(
  before: EditLoanSnapshot,
  after: EditLoanSnapshot,
): EditChangeItem[] {
  const changes: EditChangeItem[] = [];
  const pushIfChanged = (label: string, b: string, a: string) => {
    if (b !== a) {
      changes.push({ label, before: b || '-', after: a || '-' });
    }
  };

  pushIfChanged('CIF', before.cif.trim(), after.cif.trim());
  pushIfChanged('Nama Customer', before.namaCustomer.trim(), after.namaCustomer.trim());
  pushIfChanged('Nomor Pinjaman', before.numberLoan.trim(), after.numberLoan.trim());
  pushIfChanged('Nama Kreditur', before.namaKreditur.trim(), after.namaKreditur.trim());
  pushIfChanged(
    'Tanggal Perjanjian',
    formatDateId(before.tanggalPerjanjianKredit),
    formatDateId(after.tanggalPerjanjianKredit),
  );
  pushIfChanged(
    'Nomor Perjanjian',
    before.nomorPerjanjianKredit.trim(),
    after.nomorPerjanjianKredit.trim(),
  );
  pushIfChanged('Plafon', formatRupiah(before.plafon), formatRupiah(after.plafon));
  pushIfChanged('Lokasi Penyimpanan', before.slotKode ?? '-', after.slotKode ?? '-');

  const maxJaminan = Math.max(before.jaminan.length, after.jaminan.length);
  for (let i = 0; i < maxJaminan; i++) {
    const bj = before.jaminan[i];
    const aj = after.jaminan[i];
    const bText = bj ? formatJaminan(bj) : '(tidak ada)';
    const aText = aj ? formatJaminan(aj) : '(dihapus)';
    if (bText !== aText) {
      changes.push({
        label: `Dokumen Jaminan #${i + 1}`,
        before: bText,
        after: aText,
      });
    }
  }

  return changes;
}

@Injectable({ providedIn: 'root' })
export class EditRequestService {
  readonly pendingCount = signal(0);

  async refreshPendingCount(): Promise<number> {
    const count = await db.editRequests.where('status').equals('PENDING').count();
    this.pendingCount.set(count);
    return count;
  }

  async getAll(): Promise<EditRequest[]> {
    const all = await db.editRequests.toArray();
    return all.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }

  async getByUser(username: string): Promise<EditRequest[]> {
    const clean = username.trim().toLowerCase();
    const list = await db.editRequests.where('requestedBy').equals(clean).toArray();
    return list.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }

  async getByLoan(loanId: number): Promise<EditRequest[]> {
    const list = await db.editRequests.where('loanId').equals(loanId).toArray();
    return list.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }

  async getPendingForLoan(loanId: number): Promise<EditRequest | null> {
    const list = await db.editRequests.where('loanId').equals(loanId).toArray();
    return list.find((r) => r.status === 'PENDING') ?? null;
  }

  /**
   * Mengambil status permintaan edit paling relevan untuk sebuah pinjaman & user:
   * prioritas PENDING > permintaan terbaru (REJECTED / APPROVED).
   */
  async getLatestForLoanAndUser(
    loanId: number,
    username: string,
  ): Promise<EditRequest | null> {
    const clean = username.trim().toLowerCase();
    const items = (await this.getByLoan(loanId)).filter((r) => r.requestedBy === clean);
    if (items.length === 0) return null;
    const pending = items.find((r) => r.status === 'PENDING');
    if (pending) return pending;
    return items[0];
  }

  /**
   * Menyimpan usulan perubahan edit/pindah laci dari user biasa untuk ditinjau Admin.
   * Data pinjaman asli belum berubah sampai Admin menekan Setujui.
   */
  async submitEditForApproval(input: SubmitEditForApprovalInput): Promise<EditRequest> {
    const requestedBy = input.requestedBy.trim().toLowerCase();
    if (!requestedBy) {
      throw new Error('Pengguna pengaju tidak valid.');
    }

    const changes = computeLoanDiff(input.before, input.after);
    if (changes.length === 0) {
      throw new Error('Tidak ada perubahan data yang terdeteksi.');
    }

    const created = await db.transaction('rw', db.editRequests, async () => {
      const existing = await db.editRequests.where('loanId').equals(input.loanId).toArray();
      if (existing.some((r) => r.status === 'PENDING')) {
        throw new Error(
          'Berkas ini masih memiliki perubahan yang menunggu persetujuan Admin.',
        );
      }

      const reason =
        input.reason?.trim() ||
        input.after.reason?.trim() ||
        `Mengubah ${changes.map((c) => c.label).join(', ')}`;

      const record: EditRequest = {
        loanId: input.loanId,
        cif: input.before.cif,
        numberLoan: input.before.numberLoan,
        namaCustomer: input.before.namaCustomer,
        requestedBy,
        requestedByName: input.requestedByName.trim() || requestedBy,
        reason,
        status: 'PENDING',
        beforeSnapshot: input.before,
        afterPayload: input.after,
        changes,
        createdAt: new Date(),
      };
      const id = await db.editRequests.add(record);
      return { ...record, id };
    });

    await this.refreshPendingCount();
    return created;
  }

  /** Menandai permintaan telah disetujui (dipanggil setelah perubahan berhasil diterapkan ke DB). */
  async markApproved(id: number, adminUsername: string, adminNote?: string): Promise<void> {
    await db.transaction('rw', db.editRequests, async () => {
      const req = await db.editRequests.get(id);
      if (!req) throw new Error('Permintaan tidak ditemukan.');
      if (req.status !== 'PENDING') {
        throw new Error('Hanya permintaan berstatus Menunggu yang dapat disetujui.');
      }
      await db.editRequests.update(id, {
        status: 'APPROVED',
        reviewedBy: adminUsername.trim().toLowerCase(),
        reviewedAt: new Date(),
        adminNote: adminNote?.trim() || undefined,
      });
    });
    await this.refreshPendingCount();
  }

  /** Menolak permintaan — catatan perbaikan WAJIB diisi oleh Admin. */
  async rejectRequest(id: number, adminUsername: string, adminNote: string): Promise<void> {
    const cleanNote = adminNote.trim();
    if (!cleanNote) {
      throw new Error('Catatan perbaikan wajib diisi saat menolak perubahan.');
    }

    await db.transaction('rw', db.editRequests, async () => {
      const req = await db.editRequests.get(id);
      if (!req) throw new Error('Permintaan tidak ditemukan.');
      if (req.status !== 'PENDING') {
        throw new Error('Hanya permintaan berstatus Menunggu yang dapat ditolak.');
      }
      await db.editRequests.update(id, {
        status: 'REJECTED',
        reviewedBy: adminUsername.trim().toLowerCase(),
        reviewedAt: new Date(),
        adminNote: cleanNote,
      });
    });
    await this.refreshPendingCount();
  }
}
