/**
 * Dirty Dozen Security Test Suite for KPJM NTB Firestore Rules.
 * Run against Firebase Local Emulator Suite when @firebase/rules-unit-testing is installed.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'create' | 'update' | 'get' | 'list';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Create',
    operation: 'create',
    path: 'usulan/u1',
    auth: null,
    payload: { ownerId: 'anon', kategoriKode: 'A' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Email Create',
    operation: 'create',
    path: 'usulan/u1',
    auth: { uid: 'user1', email: 'u@example.com', email_verified: false },
    payload: { ownerId: 'user1', kategoriKode: 'A' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity Spoofing',
    operation: 'create',
    path: 'usulan/u1',
    auth: { uid: 'attacker', email: 'a@example.com', email_verified: true },
    payload: { ownerId: 'victim', kategoriKode: 'A' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow Field Injection',
    operation: 'create',
    path: 'usulan/u1',
    auth: { uid: 'user1', email: 'u@example.com', email_verified: true },
    payload: { ownerId: 'user1', kategoriKode: 'A', isApproved: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: 'usulan/u1',
    auth: { uid: 'user1', email: 'u@example.com', email_verified: true },
    payload: { ownerId: 'user1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Malicious Oversized / Invalid Document ID',
    operation: 'create',
    path: `usulan/${'x'.repeat(200)}`,
    auth: { uid: 'user1', email: 'u@example.com', email_verified: true },
    payload: { ownerId: 'user1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Oversized String Poisoning',
    operation: 'create',
    path: 'usulan/u1',
    auth: { uid: 'user1', email: 'u@example.com', email_verified: true },
    payload: { ownerId: 'user1', kegiatan: 'A'.repeat(500) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Invalid Enum Value',
    operation: 'create',
    path: 'usulan/u1',
    auth: { uid: 'user1', email: 'u@example.com', email_verified: true },
    payload: { ownerId: 'user1', kategoriKode: 'Z', tahunPengusulan: 2035 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Out-of-Bounds Coordinates',
    operation: 'update',
    path: 'usulan/u1',
    auth: { uid: 'user1', email: 'u@example.com', email_verified: true },
    payload: { latitude: 999, longitude: -500 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Cross-Tenant List Scraping',
    operation: 'list',
    path: 'usulan',
    auth: { uid: 'attacker', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Immutable Owner Tampering on Update',
    operation: 'update',
    path: 'usulan/u1',
    auth: { uid: 'user1', email: 'u@example.com', email_verified: true },
    payload: { ownerId: 'otherUser' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'PII Cross-User Read',
    operation: 'get',
    path: 'users/userB/private/profile',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
