# Security Specification — ArsipJaminan Firestore

## 1. Data Invariants
1. **Verified Identity**: Seluruh akses baca/tulis memerlukan `request.auth != null` dan `request.auth.token.email_verified == true`.
2. **RBAC Strict Isolation**:
   - Super User (Admin) adalah email bootstrap terverifikasi `loan.bankaltimtara@gmail.com` atau pengguna dengan dokumen `/users/{uid}` bernilai `role == 'ADMIN'` dan `active == true`.
   - User biasa (`USER`) yang baru login pertama kali dibuat dengan `active: false` (menunggu aktivasi Admin) dan tidak memiliki akses ke koleksi arsip sampai Admin mengaktifkannya (`active: true`).
   - Non-admin tidak boleh mengubah `role` atau `active` pada dokumen `/users/{uid}`.
3. **PII Isolation**:
   - `/users/{userId}` hanya bisa dibaca oleh pemilik (`uid == userId`) atau Admin. `list` hanya untuk Admin.
4. **Loan & Slot Integrity**:
   - Dokumen `loans` wajib memiliki `plafon > 0`, `status` bernilai `AKTIF` atau `LUNAS`, dan `numberLoan` unik via `/loanNumbers/{numberKey}`.
   - Transisi `LUNAS` bersifat terminal bagi user biasa (tidak dapat dikembalikan ke `AKTIF` atau diubah kecuali oleh Admin).
5. **Audit Immutability**:
   - `auditLogs` wajib menyertakan `actorUid == request.auth.uid` saat dibuat oleh user biasa. User biasa tidak dapat mengubah atau menghapus log audit.
6. **EditRequest Ownership & Query Enforcer**:
   - User biasa hanya boleh membuat `editRequests` dengan `requestedByUid == request.auth.uid` dan `status == 'PENDING'`.
   - `allow list` pada `editRequests` hanya mengizinkan Admin atau query yang disaring `resource.data.requestedByUid == request.auth.uid`.
   - Hanya Admin yang boleh menyetujui (`APPROVED`) atau menolak (`REJECTED`) permintaan edit. Setelah berstatus non-`PENDING`, status tidak dapat diubah kembali oleh non-admin.
7. **ID Poisoning & Shadow Fields**:
   - Seluruh document ID wajib memenuhi `^[a-zA-Z0-9_\-]+$` dengan panjang `<= 128`.
   - Seluruh helper `isValid[Entity]` membatasi `keys().hasOnly(...)` dan batas `.size()` pada setiap string dan list.

## 2. The "Dirty Dozen" Attack Payloads
1. Unverified admin email spoof (`email: 'loan.bankaltimtara@gmail.com', email_verified: false`) -> `PERMISSION_DENIED`.
2. Self-elevation on user create (`users/{uid}` with `role: 'ADMIN', active: true`) -> `PERMISSION_DENIED`.
3. Non-admin toggling own `active` field to `true` -> `PERMISSION_DENIED`.
4. Non-admin listing all `/users` documents (PII leak) -> `PERMISSION_DENIED`.
5. Inactive user (`active: false`) reading `/loans` or `/cif` -> `PERMISSION_DENIED`.
6. Ghost/shadow field injection on `/loans/{id}` (`isAdminOverride: true`) -> `PERMISSION_DENIED`.
7. Oversized string ID poisoning on `/cif/{id}` (> 128 chars or containing spaces/symbols) -> `PERMISSION_DENIED`.
8. Forged `actorUid` in `/auditLogs/{id}` (`actorUid: 'other-user-uid'`) -> `PERMISSION_DENIED`.
9. Non-admin deleting `/auditLogs/{id}` -> `PERMISSION_DENIED`.
10. Non-admin creating `/editRequests/{id}` pre-set to `status: 'APPROVED'` -> `PERMISSION_DENIED`.
11. Non-admin approving own `/editRequests/{id}` (`status: 'PENDING' -> 'APPROVED'`) -> `PERMISSION_DENIED`.
12. Non-admin reading another user's `/editRequests` via unfiltered `list` query -> `PERMISSION_DENIED`.
