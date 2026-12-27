import { Injectable } from '@angular/core';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { OperationType, handleFirestoreError } from '../firebase/firestore-errors';
import { COLLECTIONS, mapAuditLog } from '../firebase/firestore-mappers';
import { AuditLog } from '../models';

@Injectable({ providedIn: 'root' })
export class AuditService {
  async getAll(): Promise<AuditLog[]> {
    try {
      const q = query(
        collection(db, COLLECTIONS.auditLogs),
        orderBy('createdAt', 'desc'),
        limit(500),
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => mapAuditLog(d.data() as Record<string, unknown>));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.auditLogs);
    }
  }

  async getByLoan(loanId: number): Promise<AuditLog[]> {
    try {
      const q = query(
        collection(db, COLLECTIONS.auditLogs),
        where('loanId', '==', loanId),
        limit(200),
      );
      const snap = await getDocs(q);
      const items = snap.docs.map((d) => mapAuditLog(d.data() as Record<string, unknown>));
      return items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.auditLogs);
    }
  }
}
