import { BACKUP_VERSION, parseBackup } from './backup-format';

function validFile() {
  return {
    app: 'arsip-jaminan',
    version: BACKUP_VERSION,
    exportedAt: '2026-01-02T03:04:05.000Z',
    counts: { cif: 1, loans: 1, jaminan: 1, slots: 1 },
    cif: [{ cif: 'C1', nama: 'Budi', createdAt: '2026-01-01T00:00:00.000Z' }],
    loans: [
      {
        id: 7,
        cif: 'C1',
        numberLoan: 'L-1',
        namaKreditur: 'Budi',
        tanggalPerjanjianKredit: '2026-01-01T00:00:00.000Z',
        nomorPerjanjianKredit: 'P-1',
        plafon: 1_000_000,
        status: 'AKTIF',
        slotKode: 'A-1',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    jaminan: [
      {
        id: 3,
        loanId: 7,
        jenis: 'SK 100',
        nama: 'SK Budi',
        nomor: 'S-1',
        tanggalSk: '2026-01-01T00:00:00.000Z',
        jenisBerkas: 'ASLI',
      },
    ],
    slots: [
      {
        kode: 'A-1',
        laci: 'A',
        rak: 1,
        status: 'TERISI',
        loanId: 7,
        cif: 'C1',
        occupiedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  };
}

describe('parseBackup', () => {
  it('menerima backup yang valid dan mengembalikan tanggal sebagai Date', () => {
    const data = parseBackup(JSON.stringify(validFile()));

    expect(data.loans.length).toBe(1);
    expect(data.loans[0].createdAt).toBeInstanceOf(Date);
    expect(data.slots[0].occupiedAt).toBeInstanceOf(Date);
    expect(data.counts).toEqual({ cif: 1, loans: 1, jaminan: 1, slots: 1 });
  });

  it('menghitung ulang counts dari isi file, bukan dari header', () => {
    const file = validFile();
    file.counts = { cif: 99, loans: 99, jaminan: 99, slots: 99 };

    expect(parseBackup(JSON.stringify(file)).counts).toEqual({
      cif: 1,
      loans: 1,
      jaminan: 1,
      slots: 1,
    });
  });

  it('menolak JSON yang rusak', () => {
    expect(() => parseBackup('{bukan json')).toThrowError(/bukan JSON yang valid/);
  });

  it('menolak file yang bukan backup Arsip Jaminan', () => {
    const file = { ...validFile(), app: 'aplikasi-lain' };

    expect(() => parseBackup(JSON.stringify(file))).toThrowError(/bukan backup/);
  });

  it('menolak versi backup yang tidak didukung', () => {
    const file = { ...validFile(), version: 99 };

    expect(() => parseBackup(JSON.stringify(file))).toThrowError(/Versi backup 99/);
  });

  it('menolak file yang kehilangan salah satu bagian', () => {
    const { slots: _slots, ...tanpaSlots } = validFile();

    expect(() => parseBackup(JSON.stringify(tanpaSlots))).toThrowError(
      /"slots" harus berupa daftar/,
    );
  });

  it('menolak slot dengan kode ganda', () => {
    const file = validFile();
    file.slots.push({ ...file.slots[0] });

    expect(() => parseBackup(JSON.stringify(file))).toThrowError(/muncul lebih dari sekali/);
  });

  it('menolak jaminan yang menunjuk pinjaman tidak ada', () => {
    const file = validFile();
    file.jaminan[0].loanId = 999;

    expect(() => parseBackup(JSON.stringify(file))).toThrowError(/tidak ada di file/);
  });

  it('menolak pinjaman yang menunjuk slot tidak ada', () => {
    const file = validFile();
    file.loans[0].slotKode = 'Z-9';

    expect(() => parseBackup(JSON.stringify(file))).toThrowError(/slot "Z-9" yang tidak ada/);
  });

  it('menolak status pinjaman di luar AKTIF dan LUNAS', () => {
    const file = validFile();
    file.loans[0].status = 'BATAL';

    expect(() => parseBackup(JSON.stringify(file))).toThrowError(
      /harus salah satu dari AKTIF, LUNAS/,
    );
  });

  it('menolak file yang kehilangan header app', () => {
    const { app: _app, ...tanpaApp } = validFile();

    expect(() => parseBackup(JSON.stringify(tanpaApp))).toThrowError(/bukan backup/);
  });

  it('menolak nomor pinjaman ganda', () => {
    const file = validFile();
    file.loans.push({
      ...file.loans[0],
      id: 8,
      slotKode: undefined as unknown as string,
      status: 'LUNAS',
    });

    expect(() => parseBackup(JSON.stringify(file))).toThrowError(/muncul lebih dari sekali/);
  });

  it('menolak inkonsistensi antara slot TERISI dan pinjaman LUNAS', () => {
    const file = validFile();
    file.loans[0].status = 'LUNAS';

    expect(() => parseBackup(JSON.stringify(file))).toThrowError(/tidak sinkron/);
  });

  it('menolak slot KOSONG yang masih menyimpan loanId', () => {
    const file = validFile();
    file.loans[0].status = 'LUNAS';
    file.slots[0].status = 'KOSONG';

    expect(() => parseBackup(JSON.stringify(file))).toThrowError(/masih menunjuk pinjaman/);
  });

  it('menolak pinjaman AKTIF yang menunjuk slot KOSONG', () => {
    const file = validFile();
    file.slots[0].status = 'KOSONG';
    delete (file.slots[0] as { loanId?: number }).loanId;

    expect(() => parseBackup(JSON.stringify(file))).toThrowError(/tidak sinkron/);
  });

  it('dapat dibaca ulang setelah disimpan sebagai JSON (round-trip)', () => {
    const pertama = parseBackup(JSON.stringify(validFile()));
    const kedua = parseBackup(JSON.stringify(pertama));

    expect(kedua.counts).toEqual(pertama.counts);
    expect(kedua.loans[0].createdAt).toBeInstanceOf(Date);
    expect(kedua.loans[0].createdAt.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(kedua.slots[0].occupiedAt?.toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });

  it('tetap menerima backup versi 1 tanpa auditLogs', () => {
    const fileV1 = { ...validFile(), version: 1 };
    const parsed = parseBackup(JSON.stringify(fileV1));

    expect(parsed.counts).toEqual({ cif: 1, loans: 1, jaminan: 1, slots: 1 });
    expect(parsed.auditLogs).toBeUndefined();
  });

  it('memvalidasi dan mengembalikan auditLogs sebagai Date pada backup versi 2', () => {
    const file = {
      ...validFile(),
      auditLogs: [
        {
          id: 1,
          action: 'INPUT',
          loanId: 7,
          numberLoan: 'L-1',
          cif: 'C1',
          summary: 'Input berkas baru di A-1',
          reason: 'Berkas lengkap',
          createdAt: '2026-01-02T00:00:00.000Z',
        },
      ],
    };

    const parsed = parseBackup(JSON.stringify(file));
    expect(parsed.auditLogs).toHaveLength(1);
    expect(parsed.auditLogs?.[0].createdAt).toBeInstanceOf(Date);
    expect(parsed.auditLogs?.[0].reason).toBe('Berkas lengkap');
  });
});
