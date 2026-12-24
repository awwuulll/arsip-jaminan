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

  it('membuat 1 Filing Cabinet dengan 5 laci x 50 berkas (250 posisi)', async () => {
    const res = await svc.seedCabinet(' fc1 ');
    expect(res).toEqual({ added: 250, laciCount: 5, capacityPerLaci: 50 });

    const all = await svc.getAll();
    expect(all).toHaveLength(250);

    const summaries = await svc.getLaciSummaries();
    expect(summaries).toHaveLength(5);
    expect(summaries.map((s) => s.laci)).toEqual([
      'FC1-L1',
      'FC1-L2',
      'FC1-L3',
      'FC1-L4',
      'FC1-L5',
    ]);
    expect(summaries.every((s) => s.capacity === 50 && s.emptyCount === 50 && !s.isFull)).toBe(true);

    // Panggilan ulang bersifat idempoten
    const repeat = await svc.seedCabinet('FC1');
    expect(repeat.added).toBe(0);
  });

  it('mendukung kustomisasi jumlah laci dan kapasitas (mis. 4 laci x 60 berkas = 240 posisi)', async () => {
    const res = await svc.seedCabinet('fc-custom', 4, 60);
    expect(res).toEqual({ added: 240, laciCount: 4, capacityPerLaci: 60 });

    const summaries = await svc.getLaciSummaries();
    expect(summaries).toHaveLength(4);
    expect(summaries.every((s) => s.capacity === 60 && s.emptyCount === 60 && !s.isFull)).toBe(true);
  });

  it('menolak kapasitas per laci melebihi 200 berkas', async () => {
    await expect(svc.seedCabinet('FC2', 5, 201)).rejects.toThrow(/antara 1 sampai 200/);
    await expect(svc.seedCabinet('   ')).rejects.toThrow(/wajib diisi/);
  });

  it('menghapus laci dan kabinet kosong, serta menolak jika masih ada berkas aktif', async () => {
    await svc.seed('A', 4);
    expect(await svc.deleteLaci('A')).toBe(4);
    expect(await svc.getAll()).toHaveLength(0);

    await svc.seedCabinet('FC1');
    await db.slots.update('FC1-L1-1', { status: 'TERISI', loanId: 1, cif: 'C1' });
    await expect(svc.deleteLaci('FC1-L1')).rejects.toThrow(/masih berisi 1 berkas aktif/);
    await expect(svc.deleteKabinet('FC1')).rejects.toThrow(/Masih ada 1 berkas aktif/);

    await db.slots.update('FC1-L1-1', { status: 'KOSONG', loanId: undefined, cif: undefined });
    expect(await svc.deleteKabinet('FC1')).toBe(250);
    expect(await svc.getAll()).toHaveLength(0);
  });
});
