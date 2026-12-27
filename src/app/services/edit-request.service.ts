import { Injectable, signal } from '@angular/core';
import { db } from '../db/app.db';
import { EditRequest } from '../models';

export interface CreateEditRequestInput {
  loanId: number;
  cif: string;
  numberLoan: string;
  namaCustomer?: string;
  requestedBy: string;
  requestedByName: string;
  reason: string;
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

  /**
   * Mengambil status permintaan edit paling relevan untuk sebuah pinjaman & user:
   * prioritas APPROVED > PENDING > permintaan terbaru (REJECTED / USED).
   */
  async getLatestForLoanAndUser(
    loanId: number,
    username: string,
  ): Promise<EditRequest | null> {
    const clean = username.trim().toLowerCase();
    const items = (await this.getByLoan(loanId)).filter((r) => r.requestedBy === clean);
    if (items.length === 0) return null;
    const approved = items.find((r) => r.status === 'APPROVED');
    if (approved) return approved;
    const pending = items.find((r) => r.status === 'PENDING');
    if (pending) return pending;
    return items[0];
  }

  async hasApprovedRequest(loanId: number, username: string): Promise<EditRequest | null> {
    const clean = username.trim().toLowerCase();
    const items = await db.editRequests.where('loanId').equals(loanId).toArray();
    return (
      items.find((r) => r.requestedBy === clean && r.status === 'APPROVED') ?? null
    );
  }

  async createRequest(input: CreateEditRequestInput): Promise<EditRequest> {
    const requestedBy = input.requestedBy.trim().toLowerCase();
    const reason = input.reason.trim();
    if (!requestedBy) {
      throw new Error('Pengguna pemohon tidak valid.');
    }
    if (!reason) {
      throw new Error('Alasan pengajuan edit wajib diisi.');
    }

    const created = await db.transaction('rw', db.editRequests, async () => {
      const existing = await db.editRequests.where('loanId').equals(input.loanId).toArray();
      const userExisting = existing.filter((r) => r.requestedBy === requestedBy);
      if (userExisting.some((r) => r.status === 'PENDING')) {
        throw new Error('Anda sudah memiliki pengajuan yang menunggu persetujuan admin.');
      }
      if (userExisting.some((r) => r.status === 'APPROVED')) {
        throw new Error('Pengajuan edit Anda untuk berkas ini sudah disetujui.');
      }

      const record: EditRequest = {
        loanId: input.loanId,
        cif: input.cif,
        numberLoan: input.numberLoan,
        namaCustomer: input.namaCustomer,
        requestedBy,
        requestedByName: input.requestedByName.trim() || requestedBy,
        reason,
        status: 'PENDING',
        createdAt: new Date(),
      };
      const id = await db.editRequests.add(record);
      return { ...record, id };
    });

    await this.refreshPendingCount();
    return created;
  }

  async approveRequest(id: number, adminUsername: string, adminNote?: string): Promise<void> {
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

  async rejectRequest(id: number, adminUsername: string, adminNote?: string): Promise<void> {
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
        adminNote: adminNote?.trim() || undefined,
      });
    });
    await this.refreshPendingCount();
  }

  /**
   * Menandai izin edit yang sudah disetujui menjadi USED setelah user menyimpan perubahan.
   * Setelah itu, user harus mengajukan ulang dan disetujui admin lagi untuk mengedit kembali.
   */
  async consumeApprovedRequest(loanId: number, username: string): Promise<void> {
    const clean = username.trim().toLowerCase();
    await db.transaction('rw', db.editRequests, async () => {
      const items = await db.editRequests.where('loanId').equals(loanId).toArray();
      const approved = items.filter(
        (r) => r.requestedBy === clean && r.status === 'APPROVED',
      );
      const now = new Date();
      for (const req of approved) {
        if (req.id !== undefined) {
          await db.editRequests.update(req.id, {
            status: 'USED',
            usedAt: now,
          });
        }
      }
    });
    await this.refreshPendingCount();
  }
}
