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

export interface Slot {
  kode: string; // PK, mis. "A-1"
  laci: string;
  rak: number;
  status: 'KOSONG' | 'TERISI';
  loanId?: number;
  cif?: string;
  occupiedAt?: Date;
}
