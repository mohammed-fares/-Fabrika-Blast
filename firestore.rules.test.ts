// Phase 0 Security Test Matrix for Fabrika Blast Firestore Rules
export const dirtyDozenTestCases = [
  { name: 'Ghost field injection on /bookings create', path: '/bookings/b1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Forged deposit_paid on public booking create', path: '/bookings/b2', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Unauthenticated list on /bookings PII', path: '/bookings', op: 'list', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified email admin spoof', path: '/site_config/main', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Self-admin privilege escalation on /admins', path: '/admins/attacker', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin site_config tamper', path: '/site_config/main', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin service price tamper', path: '/services/s1', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'ID poisoning on /bookings', path: '/bookings/bad.id$123', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized notes string > 500 chars', path: '/bookings/b3', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Unbounded features array > 10 items', path: '/services/s1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Backdated createdAt forgery', path: '/bookings/b4', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin read on /admin_settings/payments', path: '/admin_settings/payments', op: 'get', expected: 'PERMISSION_DENIED' },
];
