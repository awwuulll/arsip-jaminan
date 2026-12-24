import { Injectable } from '@angular/core';
import { db } from '../db/app.db';
import { AuditLog } from '../models';

@Injectable({ providedIn: 'root' })
export class AuditService {
  async getAll(): Promise<AuditLog[]> {
    const items = await db.auditLogs.toArray();
    return items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async getByLoan(loanId: number): Promise<AuditLog[]> {
    const items = await db.auditLogs.where('loanId').equals(loanId).toArray();
    return items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }
}
