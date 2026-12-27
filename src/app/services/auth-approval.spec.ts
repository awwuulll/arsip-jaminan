import { db } from '../db/app.db';
import { AuthService } from './auth.service';
import { EditRequestService } from './edit-request.service';

beforeEach(async () => {
  localStorage.clear();
  await db.delete();
  await db.open();
});

afterAll(async () => {
  await db.close();
});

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
  it('mengelola alur PENDING -> APPROVED -> USED dan memaksa request ulang setelah disimpan', async () => {
    const reqSvc = new EditRequestService();

    const created = await reqSvc.createRequest({
      loanId: 7,
      cif: '10001',
      numberLoan: '2026001',
      namaCustomer: 'Budi',
      requestedBy: 'staff01',
      requestedByName: 'Staff Satu',
      reason: 'Koreksi nomor SK',
    });
    expect(created.status).toBe('PENDING');
    expect(reqSvc.pendingCount()).toBe(1);

    // Tidak boleh mengajukan duplikat saat masih PENDING
    await expect(
      reqSvc.createRequest({
        loanId: 7,
        cif: '10001',
        numberLoan: '2026001',
        requestedBy: 'staff01',
        requestedByName: 'Staff Satu',
        reason: 'Duplikat',
      }),
    ).rejects.toThrow(/menunggu persetujuan/);

    // Admin menyetujui permintaan
    await reqSvc.approveRequest(created.id!, 'admin', 'Silakan diperbaiki');
    expect(reqSvc.pendingCount()).toBe(0);
    expect((await reqSvc.hasApprovedRequest(7, 'staff01'))?.status).toBe('APPROVED');

    // Setelah user menyimpan perubahan, izin otomatis menjadi USED
    await reqSvc.consumeApprovedRequest(7, 'staff01');
    expect(await reqSvc.hasApprovedRequest(7, 'staff01')).toBeNull();
    expect((await reqSvc.getLatestForLoanAndUser(7, 'staff01'))?.status).toBe('USED');

    // User dapat mengajukan ulang setelah izin sebelumnya USED
    const second = await reqSvc.createRequest({
      loanId: 7,
      cif: '10001',
      numberLoan: '2026001',
      requestedBy: 'staff01',
      requestedByName: 'Staff Satu',
      reason: 'Pindah ke laci FC1-L2',
    });
    expect(second.status).toBe('PENDING');
    expect(reqSvc.pendingCount()).toBe(1);
  });
});
