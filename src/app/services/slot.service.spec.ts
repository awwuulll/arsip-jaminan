import { db } from '../db/app.db';
import { SlotService } from './slot.service';

const svc = new SlotService();

beforeEach(async () => {
  await db.delete();
  await db.open();
});

afterAll(async () => {
  await db.close();
});

describe('SlotService', () => {
  it('membuat slot baru dengan huruf kapital dan melewati yang sudah ada', async () => {
    const firstAdded = await svc.seed(' a ', 3);
    expect(firstAdded).toBe(3);

    const secondAdded = await svc.seed('A', 5);
    expect(secondAdded).toBe(2);

    const all = await svc.getAll();
    expect(all.map((s) => s.kode).sort()).toEqual(['A-1', 'A-2', 'A-3', 'A-4', 'A-5']);
  });

  it('menolak nama laci kosong atau jumlah rak di luar batas', async () => {
    await expect(svc.seed('   ', 3)).rejects.toThrow(/wajib diisi/);
    await expect(svc.seed('A', 0)).rejects.toThrow(/antara 1 sampai 200/);
    await expect(svc.seed('A', -2)).rejects.toThrow(/antara 1 sampai 200/);
    await expect(svc.seed('A', 201)).rejects.toThrow(/antara 1 sampai 200/);
  });

  it('menolak mengosongkan slot yang masih dipakai pinjaman aktif', async () => {
    await svc.seed('A', 1);
    const loanId = await db.loans.add({
      cif: 'C1',
      numberLoan: 'L-1',
      namaKreditur: 'Budi',
      tanggalPerjanjianKredit: '2026-01-01T00:00:00.000Z',
      nomorPerjanjianKredit: 'P-1',
      plafon: 1_000_000,
      status: 'AKTIF',
      slotKode: 'A-1',
      createdAt: new Date(),
    });
    await db.slots.update('A-1', { status: 'TERISI', loanId, cif: 'C1' });

    await expect(svc.free('A-1')).rejects.toThrow(/masih dipakai pinjaman aktif/);
  });
});
