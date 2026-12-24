import { db } from '../db/app.db';
import { CreateLoanPayload, LoanService } from './loan.service';

const svc = new LoanService();

function payload(overrides: Partial<CreateLoanPayload> = {}): CreateLoanPayload {
  return {
    cif: 'C1',
    numberLoan: 'L-1',
    namaKreditur: 'Budi',
    tanggalPerjanjianKredit: '2026-01-01T00:00:00.000Z',
    nomorPerjanjianKredit: 'P-1',
    plafon: 1_000_000,
    slotKode: 'A-1',
    jaminan: [
      {
        jenis: 'SK 100',
        nama: 'SK Budi',
        nomor: 'S-1',
        tanggalSk: '2026-01-01T00:00:00.000Z',
        jenisBerkas: 'ASLI',
      },
    ],
    ...overrides,
  };
}

beforeEach(async () => {
  await db.delete();
  await db.open();
  await db.slots.bulkAdd([
    { kode: 'A-1', laci: 'A', rak: 1, status: 'KOSONG' },
    { kode: 'A-2', laci: 'A', rak: 2, status: 'KOSONG' },
  ]);
});

afterAll(async () => {
  await db.close();
});

describe('LoanService.createLoan', () => {
  it('menyimpan pinjaman, jaminan, dan menandai slot terpakai', async () => {
    const id = await svc.createLoan(payload());

    const loan = await db.loans.get(id);
    expect(loan?.status).toBe('AKTIF');
    expect(loan?.slotKode).toBe('A-1');

    const jaminan = await db.jaminan.where('loanId').equals(id).toArray();
    expect(jaminan).toHaveLength(1);
    expect(jaminan[0].nomor).toBe('S-1');

    const slot = await db.slots.get('A-1');
    expect(slot?.status).toBe('TERISI');
    expect(slot?.loanId).toBe(id);
    expect(slot?.cif).toBe('C1');

    const cif = await db.cif.get('C1');
    expect(cif?.nama).toBe('C1');
  });

  it('menyimpan namaCustomer untuk CIF baru dan mempertahankan CIF yang sudah ada', async () => {
    const id1 = await svc.createLoan(payload({ namaCustomer: 'Andi Wijaya' }));
    expect(id1).toBeGreaterThan(0);
    expect((await db.cif.get('C1'))?.nama).toBe('Andi Wijaya');

    const id2 = await svc.createLoan(
      payload({
        numberLoan: 'L-2',
        slotKode: 'A-2',
        namaCustomer: 'Nama Diabaikan',
      }),
    );
    expect(id2).toBeGreaterThan(id1);
    expect((await db.cif.get('C1'))?.nama).toBe('Andi Wijaya');
  });

  it('menolak nomor pinjaman ganda tanpa mengubah slot atau meninggalkan CIF yatim', async () => {
    await svc.createLoan(payload());

    await expect(svc.createLoan(payload({ cif: 'C-BARU', slotKode: 'A-2' }))).rejects.toThrow(
      /sudah ada/,
    );

    expect(await db.loans.count()).toBe(1);
    expect((await db.slots.get('A-2'))?.status).toBe('KOSONG');
    expect(await db.cif.get('C-BARU')).toBeUndefined();
  });

  it('menolak slot yang sudah terpakai', async () => {
    await svc.createLoan(payload());

    await expect(svc.createLoan(payload({ numberLoan: 'L-2' }))).rejects.toThrow(/sudah terpakai/);

    expect(await db.loans.count()).toBe(1);
  });

  it('menolak slot yang tidak ada dan tidak menulis apa pun', async () => {
    await expect(svc.createLoan(payload({ slotKode: 'Z-9' }))).rejects.toThrow(
      /Slot tidak ditemukan/,
    );

    expect(await db.loans.count()).toBe(0);
    expect(await db.jaminan.count()).toBe(0);
    expect(await db.cif.count()).toBe(0);
  });

  it('menolak input kosong/spasi atau plafon tidak valid', async () => {
    await expect(svc.createLoan(payload({ numberLoan: '   ' }))).rejects.toThrow(/wajib diisi/);
    await expect(svc.createLoan(payload({ plafon: 0 }))).rejects.toThrow(/lebih dari 0/);
    await expect(svc.createLoan(payload({ jaminan: [] }))).rejects.toThrow(/Minimal satu jaminan/);
    expect(await db.loans.count()).toBe(0);
    expect(await db.cif.count()).toBe(0);
  });
});

describe('LoanService.markLunas', () => {
  it('mengubah status menjadi LUNAS dan mengosongkan slot', async () => {
    const id = await svc.createLoan(payload());

    await svc.markLunas(id);

    const loan = await db.loans.get(id);
    expect(loan?.status).toBe('LUNAS');
    expect(loan?.tanggalLunas).toBeTruthy();

    const slot = await db.slots.get('A-1');
    expect(slot?.status).toBe('KOSONG');
    expect(slot?.loanId).toBeUndefined();
    expect(slot?.occupiedAt).toBeUndefined();
  });

  it('menolak jika pinjaman sudah LUNAS dan tidak mengganggu slot yang dipakai pinjaman lain', async () => {
    const firstId = await svc.createLoan(payload({ numberLoan: 'L-1', slotKode: 'A-1' }));
    await svc.markLunas(firstId);

    // Pinjaman baru memakai slot A-1 yang sudah kosong
    const secondId = await svc.createLoan(
      payload({ cif: 'C2', numberLoan: 'L-2', slotKode: 'A-1' }),
    );

    await expect(svc.markLunas(firstId)).rejects.toThrow(/sudah berstatus LUNAS/);

    const slot = await db.slots.get('A-1');
    expect(slot?.status).toBe('TERISI');
    expect(slot?.loanId).toBe(secondId);
  });

  it('menolak pinjaman yang tidak ada', async () => {
    await expect(svc.markLunas(999)).rejects.toThrow(/tidak ditemukan/);
  });
});

describe('LoanService.getDetail', () => {
  it('mengembalikan pinjaman, jaminan, slot, dan CIF', async () => {
    await db.cif.add({ cif: 'C1', nama: 'Siti Aminah', createdAt: new Date() });
    const id = await svc.createLoan(payload());

    const detail = await svc.getDetail(id);

    expect(detail.loan.id).toBe(id);
    expect(detail.jaminan).toHaveLength(1);
    expect(detail.slot?.kode).toBe('A-1');
    expect(detail.cif?.nama).toBe('Siti Aminah');
  });

  it('menolak pinjaman yang tidak ada', async () => {
    await expect(svc.getDetail(123)).rejects.toThrow(/tidak ditemukan/);
  });
});

describe('LoanService kapasitas laci & deleteLoan', () => {
  it('menolak input saat laci penuh (50/50) dan mengizinkan kembali setelah 1 berkas dihapus', async () => {
    const slots = Array.from({ length: 50 }, (_, i) => ({
      kode: `FC1-L1-${i + 1}`,
      kabinet: 'FC1',
      laci: 'FC1-L1',
      rak: i + 1,
      status: i < 49 ? ('TERISI' as const) : ('KOSONG' as const),
      loanId: i < 49 ? 1000 + i : undefined,
      cif: i < 49 ? `C-${i}` : undefined,
    }));
    await db.slots.bulkAdd(slots);
    const victimLoanId = await db.loans.add({
      cif: 'C-0',
      numberLoan: 'L-VICTIM',
      namaKreditur: 'Bank A',
      tanggalPerjanjianKredit: '2026-01-01T00:00:00.000Z',
      nomorPerjanjianKredit: 'P-VICTIM',
      plafon: 1_000_000,
      status: 'AKTIF',
      slotKode: 'FC1-L1-1',
      createdAt: new Date(),
    });
    await db.slots.update('FC1-L1-1', { loanId: victimLoanId });
    await db.jaminan.add({
      loanId: victimLoanId,
      jenis: 'SK 100',
      nama: 'SK Lama',
      nomor: 'SK-0',
      tanggalSk: '2026-01-01T00:00:00.000Z',
      jenisBerkas: 'ASLI',
    });

    // Isi slot ke-50 -> laci menjadi 50/50 (penuh)
    const id50 = await svc.createLoan(payload({ numberLoan: 'L-50', slotKode: 'FC1-L1-50' }));
    expect(id50).toBeGreaterThan(0);

    // Mencoba isi slot yang sudah terpakai ditolak
    await expect(
      svc.createLoan(payload({ numberLoan: 'L-51', slotKode: 'FC1-L1-50' })),
    ).rejects.toThrow(/sudah terpakai/);

    // Hapus 1 berkas dari laci tersebut -> slot kembali kosong (49/50)
    await svc.deleteLoan(victimLoanId);
    expect(await db.loans.get(victimLoanId)).toBeUndefined();
    expect(await db.jaminan.where('loanId').equals(victimLoanId).count()).toBe(0);
    expect((await db.slots.get('FC1-L1-1'))?.status).toBe('KOSONG');

    // Sekarang laci bisa diisi lagi
    const newId = await svc.createLoan(payload({ numberLoan: 'L-NEW', slotKode: 'FC1-L1-1' }));
    expect(newId).toBeGreaterThan(0);
    expect((await db.slots.get('FC1-L1-1'))?.loanId).toBe(newId);
  });

  it('mengizinkan input berkas ke-60 pada laci kustom berkapasitas 60', async () => {
    const slots = Array.from({ length: 60 }, (_, i) => ({
      kode: `FC2-L1-${i + 1}`,
      kabinet: 'FC2',
      laci: 'FC2-L1',
      rak: i + 1,
      status: i < 59 ? ('TERISI' as const) : ('KOSONG' as const),
      loanId: i < 59 ? 2000 + i : undefined,
      cif: i < 59 ? `K-${i}` : undefined,
    }));
    await db.slots.bulkAdd(slots);

    const id60 = await svc.createLoan(payload({ numberLoan: 'L-60', slotKode: 'FC2-L1-60' }));
    expect(id60).toBeGreaterThan(0);
    expect((await db.slots.get('FC2-L1-60'))?.status).toBe('TERISI');
  });

  it('menolak menghapus pinjaman yang tidak ada', async () => {
    await expect(svc.deleteLoan(9999)).rejects.toThrow(/tidak ditemukan/);
  });
});

describe('LoanService.updateLoan & auditLogs', () => {
  it('memperbarui data pinjaman, jaminan, memindahkan slot, dan mencatat riwayat audit', async () => {
    const id = await svc.createLoan(payload({ namaCustomer: 'Budi Lama', slotKode: 'A-1' }));

    await svc.updateLoan(id, {
      cif: 'C1',
      namaCustomer: 'Budi Baru',
      numberLoan: 'L-1-REV',
      namaKreditur: 'Bank B',
      tanggalPerjanjianKredit: '2026-01-05T00:00:00.000Z',
      nomorPerjanjianKredit: 'PK-1-REV',
      plafon: 2_500_000,
      slotKode: 'A-2',
      reason: 'Revisi plafon dan pindah rak',
      jaminan: [
        {
          jenis: 'SK 80',
          nama: 'SK Baru',
          nomor: 'S-2',
          tanggalSk: '2026-01-05T00:00:00.000Z',
          jenisBerkas: 'COPY',
        },
      ],
    });

    const loan = await db.loans.get(id);
    expect(loan?.numberLoan).toBe('L-1-REV');
    expect(loan?.plafon).toBe(2_500_000);
    expect(loan?.slotKode).toBe('A-2');
    expect((await db.cif.get('C1'))?.nama).toBe('Budi Baru');
    expect((await db.slots.get('A-1'))?.status).toBe('KOSONG');
    expect((await db.slots.get('A-2'))?.status).toBe('TERISI');
    expect((await db.slots.get('A-2'))?.loanId).toBe(id);

    const jaminan = await db.jaminan.where('loanId').equals(id).toArray();
    expect(jaminan).toHaveLength(1);
    expect(jaminan[0].jenis).toBe('SK 80');

    const logs = await db.auditLogs.where('loanId').equals(id).toArray();
    expect(logs.map((l) => l.action)).toEqual(['INPUT', 'PINDAH_LACI']);
    expect(logs[1].reason).toBe('Revisi plafon dan pindah rak');
  });

  it('mencatat alasan saat pelunasan dan penghapusan berkas', async () => {
    const id = await svc.createLoan(payload());
    await svc.markLunas(id, 'Lunas dipercepat');
    await svc.deleteLoan(id, 'Pembersihan arsip lama');

    const logs = await db.auditLogs.toArray();
    expect(logs.map((l) => [l.action, l.reason])).toEqual([
      ['INPUT', undefined],
      ['LUNAS', 'Lunas dipercepat'],
      ['HAPUS', 'Pembersihan arsip lama'],
    ]);
  });
});
