import { db } from '../db/app.db';
import { EditLoanSnapshot } from '../models';
import { AuthService } from './auth.service';
import { EditRequestService, computeLoanDiff } from './edit-request.service';

beforeEach(async () => {
  localStorage.clear();
  await db.delete();
  await db.open();
});

afterAll(async () => {
  await db.close();
});

const BASE_SNAPSHOT: EditLoanSnapshot = {
  cif: '10001',
  namaCustomer: 'Budi Santoso',
  numberLoan: '2026001',
  namaKreditur: 'Bank Contoh',
  tanggalPerjanjianKredit: '2026-01-10T00:00:00.000Z',
  nomorPerjanjianKredit: '998877',
  plafon: 15_000_000,
  slotKode: 'FC1-L1-1',
  jaminan: [
    {
      jenis: 'SK 100',
      nama: 'SK Budi',
      nomor: 'SK-01',
      tanggalSk: '2026-01-05T00:00:00.000Z',
      jenisBerkas: 'ASLI',
    },
  ],
};

describe('AuthService', () => {
  it('membuat akun admin default, membuat user biasa, dan memverifikasi login/status', async () => {
    const auth = new AuthService();
    await auth.init();

    // Login dengan admin default
    const admin = await auth.login('admin', 'admin123');
    expect(admin.role).toBe('ADMIN');
    expect(auth.isAdmin()).toBe(true);

    // Buat user biasa
    const staff = await auth.createUser({
      username: 'Staff01',
      displayName: 'Staff Satu',
      password: 'password123',
    });
    expect(staff.username).toBe('staff01');
    expect(staff.role).toBe('USER');

    // Password salah ditolak
    await expect(auth.login('staff01', 'salah')).rejects.toThrow(/salah/);

    // Login user biasa berhasil
    const staffSession = await auth.login('staff01', 'password123');
    expect(staffSession.role).toBe('USER');
    expect(auth.isAdmin()).toBe(false);

    // Nonaktifkan user biasa lalu login ditolak
    await auth.updateUser(staff.id!, { active: false });
    await expect(auth.login('staff01', 'password123')).rejects.toThrow(/dinonaktifkan/);

    // Login kembali sebagai admin lalu hapus user biasa berhasil
    await auth.login('admin', 'admin123');
    await auth.deleteUser(staff.id!);
    expect(await auth.countRegularUsers()).toBe(0);
  });
});

describe('EditRequestService', () => {
  it('menghitung diff sebelum/sesudah, wajib catatan saat tolak, dan mendukung ajukan ulang hingga disetujui', async () => {
    const reqSvc = new EditRequestService();

    // Tidak boleh submit tanpa perubahan
    expect(computeLoanDiff(BASE_SNAPSHOT, BASE_SNAPSHOT)).toEqual([]);
    await expect(
      reqSvc.submitEditForApproval({
        loanId: 7,
        requestedBy: 'staff01',
        requestedByName: 'Staff Satu',
        before: BASE_SNAPSHOT,
        after: BASE_SNAPSHOT,
      }),
    ).rejects.toThrow(/Tidak ada perubahan/);

    // Submit perubahan valid -> status PENDING + diff akurat
    const edited: EditLoanSnapshot = {
      ...BASE_SNAPSHOT,
      namaKreditur: 'Bank Nusantara',
      slotKode: 'FC1-L2-3',
      plafon: 20_000_000,
    };
    const created = await reqSvc.submitEditForApproval({
      loanId: 7,
      requestedBy: 'staff01',
      requestedByName: 'Staff Satu',
      before: BASE_SNAPSHOT,
      after: edited,
    });
    expect(created.status).toBe('PENDING');
    expect(reqSvc.pendingCount()).toBe(1);
    expect(created.changes?.map((c) => c.label)).toEqual([
      'Nama Kreditur',
      'Plafon',
      'Lokasi Penyimpanan',
    ]);

    // Tidak boleh submit duplikat saat masih PENDING
    await expect(
      reqSvc.submitEditForApproval({
        loanId: 7,
        requestedBy: 'staff01',
        requestedByName: 'Staff Satu',
        before: BASE_SNAPSHOT,
        after: edited,
      }),
    ).rejects.toThrow(/menunggu persetujuan/);

    // Admin menolak tanpa catatan -> wajib ditolak error
    await expect(reqSvc.rejectRequest(created.id!, 'admin', '   ')).rejects.toThrow(
      /Catatan perbaikan wajib diisi/,
    );

    // Admin menolak dengan catatan perbaikan -> berhasil
    await reqSvc.rejectRequest(created.id!, 'admin', 'Pastikan plafon sesuai akad kredit.');
    expect(reqSvc.pendingCount()).toBe(0);
    const rejected = await reqSvc.getLatestForLoanAndUser(7, 'staff01');
    expect(rejected?.status).toBe('REJECTED');
    expect(rejected?.adminNote).toBe('Pastikan plafon sesuai akad kredit.');

    // User dapat merevisi & mengajukan ulang setelah ditolak
    const revised: EditLoanSnapshot = { ...edited, plafon: 18_000_000 };
    const second = await reqSvc.submitEditForApproval({
      loanId: 7,
      requestedBy: 'staff01',
      requestedByName: 'Staff Satu',
      before: BASE_SNAPSHOT,
      after: revised,
    });
    expect(second.status).toBe('PENDING');
    expect(reqSvc.pendingCount()).toBe(1);

    // Admin menyetujui -> status APPROVED dan pendingCount kembali 0
    await reqSvc.markApproved(second.id!, 'admin', 'Sudah sesuai dokumen.');
    expect(reqSvc.pendingCount()).toBe(0);
    expect((await reqSvc.getLatestForLoanAndUser(7, 'staff01'))?.status).toBe('APPROVED');
  });
});
