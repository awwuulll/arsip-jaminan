import {
  DocumentReference,
  Transaction,
  WriteBatch,
  collection,
  doc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { AuditLog, BorrowRecord, Cif, EditRequest, Jaminan, Loan, Slot } from '../models';
import { db, toJsDate } from './firebase';

export const COLLECTIONS = {
  users: 'users',
  meta: 'meta',
  cif: 'cif',
  loans: 'loans',
  loanNumbers: 'loanNumbers',
  jaminan: 'jaminan',
  slots: 'slots',
  auditLogs: 'auditLogs',
  editRequests: 'editRequests',
  borrowRecords: 'borrowRecords',
} as const;

export interface CountersState {
  nextLoanId: number;
  nextJaminanId: number;
  nextAuditLogId: number;
  nextEditRequestId: number;
  nextBorrowId: number;
}

export function countersRef(): DocumentReference {
  return doc(db, COLLECTIONS.meta, 'counters');
}

export function parseCounters(data: Record<string, unknown> | undefined): CountersState {
  return {
    nextLoanId: typeof data?.['nextLoanId'] === 'number' && data['nextLoanId'] >= 1 ? data['nextLoanId'] : 1,
    nextJaminanId:
      typeof data?.['nextJaminanId'] === 'number' && data['nextJaminanId'] >= 1
        ? data['nextJaminanId']
        : 1,
    nextAuditLogId:
      typeof data?.['nextAuditLogId'] === 'number' && data['nextAuditLogId'] >= 1
        ? data['nextAuditLogId']
        : 1,
    nextEditRequestId:
      typeof data?.['nextEditRequestId'] === 'number' && data['nextEditRequestId'] >= 1
        ? data['nextEditRequestId']
        : 1,
    nextBorrowId:
      typeof data?.['nextBorrowId'] === 'number' && data['nextBorrowId'] >= 1
        ? data['nextBorrowId']
        : 1,
  };
}

export async function readCountersInTx(tx: Transaction): Promise<CountersState> {
  const snap = await tx.get(countersRef());
  return parseCounters(snap.exists() ? (snap.data() as Record<string, unknown>) : undefined);
}

export function writeCountersInTx(tx: Transaction, next: CountersState): void {
  tx.set(countersRef(), {
    nextLoanId: next.nextLoanId,
    nextJaminanId: next.nextJaminanId,
    nextAuditLogId: next.nextAuditLogId,
    nextEditRequestId: next.nextEditRequestId,
    nextBorrowId: next.nextBorrowId,
    updatedAt: serverTimestamp(),
  });
}

export function mapCif(data: Record<string, unknown>): Cif {
  return {
    cif: String(data['cif'] ?? ''),
    nama: String(data['nama'] ?? ''),
    ...(typeof data['alamat'] === 'string' ? { alamat: data['alamat'] } : {}),
    ...(typeof data['telepon'] === 'string' ? { telepon: data['telepon'] } : {}),
    createdAt: toJsDate(data['createdAt']),
  };
}

export function mapLoan(data: Record<string, unknown>): Loan {
  return {
    id: Number(data['id']),
    cif: String(data['cif'] ?? ''),
    numberLoan: String(data['numberLoan'] ?? ''),
    namaKreditur: String(data['namaKreditur'] ?? ''),
    tanggalPerjanjianKredit: String(data['tanggalPerjanjianKredit'] ?? ''),
    nomorPerjanjianKredit: String(data['nomorPerjanjianKredit'] ?? ''),
    plafon: Number(data['plafon'] ?? 0),
    status: data['status'] === 'LUNAS' ? 'LUNAS' : 'AKTIF',
    ...(typeof data['slotKode'] === 'string' ? { slotKode: data['slotKode'] } : {}),
    ...(typeof data['tanggalLunas'] === 'string' ? { tanggalLunas: data['tanggalLunas'] } : {}),
    createdAt: toJsDate(data['createdAt']),
  };
}

export function mapJaminan(data: Record<string, unknown>): Jaminan {
  return {
    id: Number(data['id']),
    loanId: Number(data['loanId']),
    jenis: data['jenis'] as Jaminan['jenis'],
    nama: String(data['nama'] ?? ''),
    nomor: String(data['nomor'] ?? ''),
    tanggalSk: String(data['tanggalSk'] ?? ''),
    jenisBerkas: data['jenisBerkas'] === 'COPY' ? 'COPY' : 'ASLI',
  };
}

export function mapSlot(data: Record<string, unknown>): Slot {
  return {
    kode: String(data['kode'] ?? ''),
    ...(typeof data['kabinet'] === 'string' ? { kabinet: data['kabinet'] } : {}),
    laci: String(data['laci'] ?? ''),
    rak: Number(data['rak'] ?? 1),
    status: data['status'] === 'TERISI' ? 'TERISI' : 'KOSONG',
    ...(typeof data['loanId'] === 'number' ? { loanId: data['loanId'] } : {}),
    ...(typeof data['cif'] === 'string' ? { cif: data['cif'] } : {}),
    ...(data['occupiedAt'] ? { occupiedAt: toJsDate(data['occupiedAt']) } : {}),
  };
}

export function mapAuditLog(data: Record<string, unknown>): AuditLog {
  return {
    id: Number(data['id']),
    action: data['action'] as AuditLog['action'],
    ...(typeof data['loanId'] === 'number' ? { loanId: data['loanId'] } : {}),
    numberLoan: String(data['numberLoan'] ?? ''),
    cif: String(data['cif'] ?? ''),
    summary: String(data['summary'] ?? ''),
    ...(typeof data['reason'] === 'string' ? { reason: data['reason'] } : {}),
    ...(typeof data['actorUid'] === 'string' ? { actorUid: data['actorUid'] } : {}),
    ...(typeof data['actorEmail'] === 'string' ? { actorEmail: data['actorEmail'] } : {}),
    ...(typeof data['actorName'] === 'string' ? { actorName: data['actorName'] } : {}),
    createdAt: toJsDate(data['createdAt']),
  };
}

export function mapBorrowRecord(data: Record<string, unknown>): BorrowRecord {
  return {
    id: Number(data['id']),
    loanId: Number(data['loanId']),
    numberLoan: String(data['numberLoan'] ?? ''),
    cif: String(data['cif'] ?? ''),
    ...(typeof data['namaCustomer'] === 'string' ? { namaCustomer: data['namaCustomer'] } : {}),
    ...(typeof data['slotKode'] === 'string' ? { slotKode: data['slotKode'] } : {}),
    borrowerName: String(data['borrowerName'] ?? ''),
    borrowerUnit: String(data['borrowerUnit'] ?? ''),
    purpose: String(data['purpose'] ?? ''),
    borrowedAt: toJsDate(data['borrowedAt']),
    dueDate: String(data['dueDate'] ?? ''),
    status: data['status'] === 'DIKEMBALIKAN' ? 'DIKEMBALIKAN' : 'DIPINJAM',
    ...(data['returnedAt'] ? { returnedAt: toJsDate(data['returnedAt']) } : {}),
    ...(typeof data['returnedByEmail'] === 'string'
      ? { returnedByEmail: data['returnedByEmail'] }
      : {}),
    ...(typeof data['returnNote'] === 'string' ? { returnNote: data['returnNote'] } : {}),
    createdByUid: String(data['createdByUid'] ?? ''),
    createdByEmail: String(data['createdByEmail'] ?? ''),
    createdByName: String(data['createdByName'] ?? ''),
  };
}

export function mapEditRequest(data: Record<string, unknown>): EditRequest {
  const reqType = data['requestType'];
  return {
    id: Number(data['id']),
    requestType:
      reqType === 'LUNAS' || reqType === 'HAPUS' ? reqType : 'EDIT',
    loanId: Number(data['loanId']),
    cif: String(data['cif'] ?? ''),
    numberLoan: String(data['numberLoan'] ?? ''),
    ...(typeof data['namaCustomer'] === 'string' ? { namaCustomer: data['namaCustomer'] } : {}),
    ...(typeof data['requestedByUid'] === 'string'
      ? { requestedByUid: data['requestedByUid'] }
      : {}),
    requestedBy: String(data['requestedBy'] ?? ''),
    requestedByName: String(data['requestedByName'] ?? ''),
    reason: String(data['reason'] ?? ''),
    status: data['status'] as EditRequest['status'],
    ...(data['beforeSnapshot']
      ? { beforeSnapshot: data['beforeSnapshot'] as EditRequest['beforeSnapshot'] }
      : {}),
    ...(data['afterPayload']
      ? { afterPayload: data['afterPayload'] as EditRequest['afterPayload'] }
      : {}),
    ...(Array.isArray(data['changes'])
      ? { changes: data['changes'] as EditRequest['changes'] }
      : {}),
    ...(typeof data['adminNote'] === 'string' ? { adminNote: data['adminNote'] } : {}),
    ...(typeof data['reviewedBy'] === 'string' ? { reviewedBy: data['reviewedBy'] } : {}),
    ...(data['reviewedAt'] ? { reviewedAt: toJsDate(data['reviewedAt']) } : {}),
    ...(data['usedAt'] ? { usedAt: toJsDate(data['usedAt']) } : {}),
    createdAt: toJsDate(data['createdAt']),
  };
}

/** Menjalankan sekumpulan operasi WriteBatch dalam potongan <= 400 operasi. */
export async function commitInChunks(
  ops: Array<(batch: WriteBatch) => void>,
  chunkSize = 400,
): Promise<void> {
  for (let i = 0; i < ops.length; i += chunkSize) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + chunkSize);
    for (const apply of slice) {
      apply(batch);
    }
    await batch.commit();
  }
}

export function loanDocRef(id: number) {
  return doc(collection(db, COLLECTIONS.loans), String(id));
}

export function jaminanDocRef(id: number) {
  return doc(collection(db, COLLECTIONS.jaminan), String(id));
}

export function auditLogDocRef(id: number) {
  return doc(collection(db, COLLECTIONS.auditLogs), String(id));
}

export function editRequestDocRef(id: number) {
  return doc(collection(db, COLLECTIONS.editRequests), String(id));
}

export function borrowRecordDocRef(id: number) {
  return doc(collection(db, COLLECTIONS.borrowRecords), String(id));
}
