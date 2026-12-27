export interface Cif {
  cif: string; // PK
  nama: string;
  alamat?: string;
  telepon?: string;
  createdAt: Date;
}

export type JenisJaminan = 'SK 100' | 'SK 80' | 'SK Aktif' | 'SK Taspen';
export type JenisBerkas = 'ASLI' | 'COPY';
export type StatusLoan = 'AKTIF' | 'LUNAS';

export interface Loan {
  id?: number;
  cif: string; // FK -> Cif
  numberLoan: string;
  namaKreditur: string;
  tanggalPerjanjianKredit: string; // ISO string
  nomorPerjanjianKredit: string;
  plafon: number;
  status: StatusLoan;
  slotKode?: string; // FK -> Slot
  tanggalLunas?: string;
  createdAt: Date;
}

export interface Jaminan {
  id?: number;
  loanId: number; // FK -> Loan
  jenis: JenisJaminan;
  nama: string;
  nomor: string;
  tanggalSk: string; // ISO string
  jenisBerkas: JenisBerkas;
}

export const LACI_PER_CABINET = 5;
export const CAPACITY_PER_LACI = 50;
export const MAX_CAPACITY_PER_LACI = 200;

export interface Slot {
  kode: string; // PK, mis. "FC1-L1-1" atau "A-1"
  kabinet?: string; // opsional, mis. "FC1" (Filing Cabinet)
  laci: string; // kode laci, mis. "FC1-L1" atau "A"
  rak: number; // nomor urut item di dalam laci (1..50)
  status: 'KOSONG' | 'TERISI';
  loanId?: number;
  cif?: string;
  occupiedAt?: Date;
}

export type AuditAction = 'INPUT' | 'EDIT' | 'PINDAH_LACI' | 'LUNAS' | 'HAPUS';

export interface AuditLog {
  id?: number;
  action: AuditAction;
  loanId?: number;
  numberLoan: string;
  cif: string;
  summary: string;
  reason?: string;
  createdAt: Date;
}

export type UserRole = 'ADMIN' | 'USER';

export interface AppUser {
  id?: number;
  username: string;
  displayName: string;
  role: UserRole;
  passwordHash: string;
  passwordSalt: string;
  active: boolean;
  createdAt: Date;
}

export type EditRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'USED';

export interface EditRequest {
  id?: number;
  loanId: number;
  cif: string;
  numberLoan: string;
  namaCustomer?: string;
  requestedBy: string;
  requestedByName: string;
  reason: string;
  status: EditRequestStatus;
  adminNote?: string;
  reviewedBy?: string;
  reviewedAt?: Date;
  usedAt?: Date;
  createdAt: Date;
}
