import { Injectable } from '@angular/core';
import {
  Timestamp,
  WriteBatch,
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, docKey, stripUndefined } from '../firebase/firebase';
import { OperationType, handleFirestoreError } from '../firebase/firestore-errors';
import {
  COLLECTIONS,
  auditLogDocRef,
  commitInChunks,
  countersRef,
  jaminanDocRef,
  loanDocRef,
  mapAuditLog,
  mapCif,
  mapJaminan,
  mapLoan,
  mapSlot,
  parseCounters,
} from '../firebase/firestore-mappers';
import { BACKUP_APP, BACKUP_VERSION, BackupCounts, BackupData, parseBackup } from './backup-format';
import { XLSX_MIME_TYPE, serializeBackupXlsx } from './backup-xlsx';

const LAST_BACKUP_KEY = 'arsip-jaminan:last-backup-at';

@Injectable({ providedIn: 'root' })
export class BackupService {
  /** Jumlah record per koleksi di Firestore. */
  async summary(): Promise<BackupCounts> {
    try {
      const [cif, loans, jaminan, slots] = await Promise.all([
        getCountFromServer(collection(db, COLLECTIONS.cif)),
        getCountFromServer(collection(db, COLLECTIONS.loans)),
        getCountFromServer(collection(db, COLLECTIONS.jaminan)),
        getCountFromServer(collection(db, COLLECTIONS.slots)),
      ]);
      return {
        cif: cif.data().count,
        loans: loans.data().count,
        jaminan: jaminan.data().count,
        slots: slots.data().count,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, 'backup/summary');
    }
  }

  /** Seluruh isi database Firestore dalam bentuk objek siap disimpan sebagai JSON. */
  async snapshot(): Promise<BackupData> {
    try {
      const [cifSnap, loansSnap, jaminanSnap, slotsSnap, auditSnap] = await Promise.all([
        getDocs(query(collection(db, COLLECTIONS.cif), limit(5000))),
        getDocs(query(collection(db, COLLECTIONS.loans), limit(5000))),
        getDocs(query(collection(db, COLLECTIONS.jaminan), limit(10000))),
        getDocs(query(collection(db, COLLECTIONS.slots), limit(10000))),
        getDocs(query(collection(db, COLLECTIONS.auditLogs), limit(5000))),
      ]);

      const cif = cifSnap.docs.map((d) => mapCif(d.data() as Record<string, unknown>));
      const loans = loansSnap.docs.map((d) => mapLoan(d.data() as Record<string, unknown>));
      const jaminan = jaminanSnap.docs.map((d) => mapJaminan(d.data() as Record<string, unknown>));
      const slots = slotsSnap.docs.map((d) => mapSlot(d.data() as Record<string, unknown>));
      const auditLogs = auditSnap.docs.map((d) => mapAuditLog(d.data() as Record<string, unknown>));

      return {
        app: BACKUP_APP,
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        counts: {
          cif: cif.length,
          loans: loans.length,
          jaminan: jaminan.length,
          slots: slots.length,
        },
        cif,
        loans,
        jaminan,
        slots,
        auditLogs,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'backup/snapshot');
    }
  }

  async downloadBackup(prefix = 'arsip-jaminan'): Promise<BackupCounts> {
    const data = await this.snapshot();
    this.download(data, prefix);
    this.rememberLastBackup(data.exportedAt);
    return data.counts;
  }

  async downloadBackupXlsx(prefix = 'arsip-jaminan'): Promise<BackupCounts> {
    const data = await this.snapshot();
    const bytes = await serializeBackupXlsx(data);
    this.downloadBlob(
      new Blob([bytes as BlobPart], { type: XLSX_MIME_TYPE }),
      `${prefix}-${this.stamp(new Date())}.xlsx`,
    );
    this.rememberLastBackup(data.exportedAt);
    return data.counts;
  }

  async downloadSafetyCopy(): Promise<void> {
    this.download(await this.snapshot(), 'arsip-jaminan-sebelum-restore');
  }

  async readFile(file: File): Promise<BackupData> {
    return parseBackup(await file.text());
  }

  /**
   * Ganti seluruh isi koleksi arsip Firestore dengan data backup JSON (khusus Admin).
   * Kompatibel penuh dengan backup versi 1/2 dari IndexedDB maupun Firestore.
   */
  async applyImport(data: BackupData): Promise<BackupCounts> {
    const actorUid = auth.currentUser?.uid ?? 'admin';
    const actorEmail = auth.currentUser?.email?.trim().toLowerCase() ?? 'admin@local';

    try {
      const [oldCif, oldLoans, oldLocks, oldJaminan, oldSlots, oldAudit, countersSnap] =
        await Promise.all([
          getDocs(query(collection(db, COLLECTIONS.cif), limit(5000))),
          getDocs(query(collection(db, COLLECTIONS.loans), limit(5000))),
          getDocs(query(collection(db, COLLECTIONS.loanNumbers), limit(5000))),
          getDocs(query(collection(db, COLLECTIONS.jaminan), limit(10000))),
          getDocs(query(collection(db, COLLECTIONS.slots), limit(10000))),
          getDocs(query(collection(db, COLLECTIONS.auditLogs), limit(5000))),
          getDoc(countersRef()),
        ]);

      const deleteOps: Array<(batch: WriteBatch) => void> = [
        ...oldCif.docs,
        ...oldLoans.docs,
        ...oldLocks.docs,
        ...oldJaminan.docs,
        ...oldSlots.docs,
        ...oldAudit.docs,
      ].map((d) => (batch) => {
        batch.delete(d.ref);
      });

      if (deleteOps.length) {
        await commitInChunks(deleteOps);
      }

      const writeOps: Array<(batch: WriteBatch) => void> = [];

      for (const c of data.cif) {
        writeOps.push((batch) => {
          batch.set(
            doc(db, COLLECTIONS.cif, docKey(c.cif)),
            stripUndefined({
              cif: c.cif.slice(0, 80),
              nama: c.nama.slice(0, 160),
              alamat: c.alamat?.slice(0, 400),
              telepon: c.telepon?.slice(0, 40),
              createdAt: Timestamp.fromDate(c.createdAt),
            }),
          );
        });
      }

      let maxLoanId = 0;
      for (const l of data.loans) {
        if (!l.id) continue;
        if (l.id > maxLoanId) maxLoanId = l.id;
        writeOps.push((batch) => {
          batch.set(
            loanDocRef(l.id!),
            stripUndefined({
              id: l.id,
              cif: l.cif.slice(0, 80),
              numberLoan: l.numberLoan.slice(0, 80),
              namaKreditur: l.namaKreditur.slice(0, 160),
              tanggalPerjanjianKredit: l.tanggalPerjanjianKredit.slice(0, 40),
              nomorPerjanjianKredit: l.nomorPerjanjianKredit.slice(0, 120),
              plafon: l.plafon,
              status: l.status,
              slotKode: l.slotKode?.slice(0, 80),
              tanggalLunas: l.tanggalLunas?.slice(0, 40),
              createdAt: Timestamp.fromDate(l.createdAt),
            }),
          );
          batch.set(doc(db, COLLECTIONS.loanNumbers, docKey(l.numberLoan)), {
            numberLoan: l.numberLoan.slice(0, 80),
            loanId: l.id,
            updatedAt: serverTimestamp(),
          });
        });
      }

      let maxJaminanId = 0;
      for (const j of data.jaminan) {
        if (!j.id) continue;
        if (j.id > maxJaminanId) maxJaminanId = j.id;
        writeOps.push((batch) => {
          batch.set(jaminanDocRef(j.id!), {
            id: j.id,
            loanId: j.loanId,
            jenis: j.jenis,
            nama: j.nama.slice(0, 160),
            nomor: j.nomor.slice(0, 120),
            tanggalSk: j.tanggalSk.slice(0, 40),
            jenisBerkas: j.jenisBerkas,
          });
        });
      }

      for (const s of data.slots) {
        writeOps.push((batch) => {
          batch.set(
            doc(db, COLLECTIONS.slots, docKey(s.kode)),
            stripUndefined({
              kode: s.kode.slice(0, 80),
              kabinet: s.kabinet?.slice(0, 60),
              laci: s.laci.slice(0, 60),
              rak: s.rak,
              status: s.status,
              ...(s.status === 'TERISI'
                ? {
                    loanId: s.loanId,
                    cif: s.cif?.slice(0, 80),
                    occupiedAt: s.occupiedAt ? Timestamp.fromDate(s.occupiedAt) : undefined,
                  }
                : {}),
            }),
          );
        });
      }

      let maxAuditId = 0;
      const auditLogs = data.auditLogs ?? [];
      auditLogs.forEach((a, idx) => {
        const id = a.id && a.id >= 1 ? a.id : idx + 1;
        if (id > maxAuditId) maxAuditId = id;
        writeOps.push((batch) => {
          batch.set(
            auditLogDocRef(id),
            stripUndefined({
              id,
              action: a.action,
              loanId: a.loanId,
              numberLoan: a.numberLoan.slice(0, 80),
              cif: a.cif.slice(0, 80),
              summary: a.summary.slice(0, 400),
              reason: a.reason?.slice(0, 500),
              actorUid: a.actorUid?.slice(0, 128) || actorUid,
              actorEmail: a.actorEmail?.slice(0, 200) || actorEmail,
              createdAt: Timestamp.fromDate(a.createdAt),
            }),
          );
        });
      });

      const currentCounters = parseCounters(
        countersSnap.exists() ? (countersSnap.data() as Record<string, unknown>) : undefined,
      );
      writeOps.push((batch) => {
        batch.set(countersRef(), {
          nextLoanId: Math.max(currentCounters.nextLoanId, maxLoanId + 1),
          nextJaminanId: Math.max(currentCounters.nextJaminanId, maxJaminanId + 1),
          nextAuditLogId: Math.max(currentCounters.nextAuditLogId, maxAuditId + 1),
          nextEditRequestId: currentCounters.nextEditRequestId,
          updatedAt: serverTimestamp(),
        });
      });

      await commitInChunks(writeOps);
      return data.counts;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'backup/restore');
    }
  }

  lastBackupAt(): string | null {
    try {
      return localStorage.getItem(LAST_BACKUP_KEY);
    } catch {
      return null;
    }
  }

  private rememberLastBackup(iso: string): void {
    try {
      localStorage.setItem(LAST_BACKUP_KEY, iso);
    } catch {
      // Abaikan jika penyimpanan lokal tidak tersedia
    }
  }

  private download(data: BackupData, prefix: string): void {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    this.downloadBlob(blob, `${prefix}-${this.stamp(new Date())}.json`);
  }

  private downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private stamp(date: Date): string {
    const pad = (value: number) => String(value).padStart(2, '0');
    return (
      `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
      `-${pad(date.getHours())}${pad(date.getMinutes())}`
    );
  }
}
