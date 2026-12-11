# Security Specification — KPJM NTB Usulan Program & Sebaran Lokasi

## 1. Data Invariants

1. **Ownership & Access Control**: Every `UsulanProgram` document in `/usulan/{usulanId}` belongs to a single verified `ownerId` matching `request.auth.uid` on creation. Only the owner or a verified bootstrapped admin (`sinkronisasiprogrambpbpkntb@gmail.com` with `email_verified == true` or `/admins/{uid}`) may read, list, update, or delete that document.
2. **Email Verification**: All mutations (`create`, `update`, `delete`) require `request.auth.token.email_verified == true`.
3. **Immutable Identity & Timestamps**: `ownerId` and `createdAt` are immutable after creation; `createdAt` must equal `request.time` on `create`, and `updatedAt` must equal `request.time` on both `create` and `update`.
4. **Strict Payload Keys & Bounds**: Every write validates exact required and allowed keys via `keys().hasAll(...)` and `keys().hasOnly(...)`, enforces explicit string `.size()` bounds, numeric range checks (e.g., NTB coordinate bounds `latitude` in `[-10.5, -7.0]` and `longitude` in `[115.0, 120.5]`), and enum allowlists (`kategoriKode` in `['A', 'B', 'C']`, `tahunPengusulan` in `[2028, 2029]`, `statusUsulan` in `['Usulan Baru', 'Stok Program']`, `koordinatSumber` in `['belum_dipetakan', 'peta_klik', 'places_api', 'manual_gps']`).
5. **PII Isolation**: User email and display name are stored strictly in `/users/{userId}/private/profile`, readable and writable only by `userId == request.auth.uid` (or admin), with `allow list: if false` to prevent scraping.
6. **Path ID Hardening**: All document IDs (`usulanId`, `userId`) are validated with `isValidId()` (`^[a-zA-Z0-9_-]+$`, max 128 chars) on single-document operations.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)

1. **Unauthenticated Create**: Creating `/usulan/u1` with `request.auth == null`.
2. **Unverified Email Create**: Creating `/usulan/u1` when `request.auth.token.email_verified == false`.
3. **Identity Spoofing**: Creating `/usulan/u1` with `ownerId: "victim_uid"` while authenticated as `"attacker_uid"`.
4. **Shadow / Ghost Field Injection**: Creating `/usulan/u1` with an extra `isApproved: true` field not in the allowlist.
5. **Client Timestamp Forgery**: Creating `/usulan/u1` with a backdated `createdAt` not equal to `request.time`.
6. **Malicious Oversized Document ID**: Creating `/usulan/` with a 500-character ID or invalid characters (`../admin`).
7. **Oversized String Poisoning**: Creating `/usulan/u1` with `kegiatan` exceeding 350 characters.
8. **Invalid Enum Value**: Creating `/usulan/u1` with `kategoriKode: "Z"` or `tahunPengusulan: 2035`.
9. **Out-of-Bounds Coordinates**: Updating `/usulan/u1` with `latitude: 999` or `longitude: "invalid"`.
10. **Cross-Tenant List Scraping**: Querying `collection(db, 'usulan')` without filtering by `ownerId == request.auth.uid` as a non-admin user.
11. **Immutable Owner Tampering on Update**: Updating `/usulan/u1` attempting to change `ownerId` or `createdAt`.
12. **PII Cross-User Read**: User A attempting to `get` `/users/userB/private/profile`.
