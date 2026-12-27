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

export type AuditAction =
  | 'INPUT'
  | 'EDIT'
  | 'PINDAH_LACI'
  | 'LUNAS'
  | 'HAPUS'
  | 'PINJAM'
  | 'KEMBALI';

export interface AuditLog {
  id?: number;
  action: AuditAction;
  loanId?: number;
  numberLoan: string;
  cif: string;
  summary: string;
  reason?: string;
  actorUid?: string;
  actorEmail?: string;
  actorName?: string;
  createdAt: Date;
}

export type BorrowStatus = 'DIPINJAM' | 'DIKEMBALIKAN';

export interface BorrowRecord {
  id?: number;
  loanId: number;
  numberLoan: string;
  cif: string;
  namaCustomer?: string;
  slotKode?: string;
  borrowerName: string;
  borrowerUnit: string;
  purpose: string;
  borrowedAt: Date;
  dueDate: string; // ISO date string
  status: BorrowStatus;
  returnedAt?: Date;
  returnedByEmail?: string;
  returnNote?: string;
  createdByUid: string;
  createdByEmail: string;
  createdByName: string;
}

export type UserRole = 'ADMIN' | 'USER';

export interface AppUser {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  createdAt: Date;
  updatedAt?: Date;
}

export type EditRequestType = 'EDIT' | 'LUNAS' | 'HAPUS';
export type EditRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'USED';

export interface EditChangeItem {
  label: string;
  before: string;
  after: string;
}

export interface EditJaminanSnapshot {
  jenis: JenisJaminan;
  nama: string;
  nomor: string;
  tanggalSk: string; // ISO string
  jenisBerkas: JenisBerkas;
}

export interface EditLoanSnapshot {
  cif: string;
  namaCustomer: string;
  numberLoan: string;
  namaKreditur: string;
  tanggalPerjanjianKredit: string; // ISO string
  nomorPerjanjianKredit: string;
  plafon: number;
  slotKode?: string;
  reason?: string;
  jaminan: EditJaminanSnapshot[];
}

export interface EditRequest {
  id?: number;
  requestType?: EditRequestType;
  loanId: number;
  cif: string;
  numberLoan: string;
  namaCustomer?: string;
  requestedByUid?: string;
  requestedBy: string;
  requestedByName: string;
  reason: string;
  status: EditRequestStatus;
  beforeSnapshot?: EditLoanSnapshot;
  afterPayload?: EditLoanSnapshot;
  changes?: EditChangeItem[];
  adminNote?: string;
  reviewedBy?: string;
  reviewedAt?: Date;
  usedAt?: Date;
  createdAt: Date;
}
