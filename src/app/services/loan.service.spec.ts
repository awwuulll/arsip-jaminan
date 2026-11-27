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
  });

  it('menolak nomor pinjaman ganda tanpa mengubah slot', async () => {
    await svc.createLoan(payload());

    await expect(svc.createLoan(payload({ slotKode: 'A-2' }))).rejects.toThrow(/sudah ada/);

    expect(await db.loans.count()).toBe(1);
    expect((await db.slots.get('A-2'))?.status).toBe('KOSONG');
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
