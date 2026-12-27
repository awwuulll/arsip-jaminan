import Dexie, { Table } from 'dexie';
import { AppUser, AuditLog, Cif, EditRequest, Jaminan, Loan, Slot } from '../models';

export class AppDatabase extends Dexie {
  cif!: Table<Cif, string>;
  loans!: Table<Loan, number>;
  jaminan!: Table<Jaminan, number>;
  slots!: Table<Slot, string>;
  auditLogs!: Table<AuditLog, number>;
  users!: Table<AppUser, number>;
  editRequests!: Table<EditRequest, number>;

  constructor() {
    super('ArsipJaminanDB');
    this.version(1).stores({
      cif: 'cif, nama',
      loans: '++id, cif, numberLoan, status, slotKode',
      jaminan: '++id, loanId, jenis, nomor',
      slots: 'kode, laci, rak, status, loanId',
    });
    this.version(2).stores({
      cif: 'cif, nama',
      loans: '++id, cif, numberLoan, status, slotKode',
      jaminan: '++id, loanId, jenis, nomor',
      slots: 'kode, laci, rak, status, loanId',
      auditLogs: '++id, loanId, action, numberLoan, cif, createdAt',
    });
    this.version(3).stores({
      cif: 'cif, nama',
      loans: '++id, cif, numberLoan, status, slotKode',
      jaminan: '++id, loanId, jenis, nomor',
      slots: 'kode, laci, rak, status, loanId',
      auditLogs: '++id, loanId, action, numberLoan, cif, createdAt',
      users: '++id, &username, role, active',
      editRequests: '++id, loanId, cif, requestedBy, status, createdAt',
    });
  }
}

export const db = new AppDatabase();
