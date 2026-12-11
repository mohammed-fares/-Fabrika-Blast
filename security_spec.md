# Security Specification & Dirty Dozen Audit (Fabrika Blast)

## 1. Data Invariants
1. **Admin Authority (`isAdmin`)**: Only verified users matching the bootstrapped owner email (`mf.z.hussein.pal@gmail.com` with `email_verified == true`) or holding a document in `/admins/{request.auth.uid}` can read PII (`/bookings`), read/write `/admin_settings`, `/ai_campaigns`, `/admins`, or mutate `/site_config`, `/services`, and `/gallery`.
2. **PII Isolation**: `/bookings/{bookingId}` contains customer names, phones, and locations; `get`, `list`, `update`, and `delete` are strictly locked to `isAdmin()`. Public booking creation (`create`) is strictly validated with bounded lengths, initial `status == 'waitlist'`, and `paymentStatus in ['unpaid', 'pending_verification']` so no visitor can forge `confirmed` or `deposit_paid`.
3. **Immutable Audit Timestamps**: All `createdAt` and `updatedAt` fields on create must equal `request.time`. On update, `createdAt` is immutable and `updatedAt == request.time`.
4. **No Arbitrary IDs or Unbounded Arrays**: Every document ID path variable is validated by `isValidId(id)` (`^[a-zA-Z0-9_\\-]+$`, max 128 chars). Arrays (`enabledGateways`, `features`, `launchChecklist`) are strictly bounded in size (`<= 12`).

## 2. Dirty Dozen Adversarial Payloads
1. **Ghost Field Injection on Booking Create**: `{ ..., isAdmin: true, verifiedDiscount: 100 }` -> Rejected by `keys().hasOnly(...)`.
2. **Status Escalation on Booking Create**: `{ ..., status: 'confirmed', paymentStatus: 'deposit_paid' }` -> Rejected by booking create state invariant.
3. **PII Scraping (`list /bookings`)**: Unauthenticated or non-admin user queries `collection(db, 'bookings')` -> `PERMISSION_DENIED`.
4. **Email Spoofing Admin Bypass**: Token with `email: 'mf.z.hussein.pal@gmail.com'` and `email_verified: false` -> Rejected by `isAdmin()`.
5. **Self-Privilege Escalation**: Non-admin user attempts `setDoc(doc(db, 'admins', uid), { role: 'super_admin' })` -> Rejected.
6. **Site Config Tampering**: Non-admin user attempts to change `whatsapp` or `depositAmountEgp` in `/site_config/main` -> Rejected.
7. **Service Price Tampering**: Non-admin updates `/services/b2b-package` with `priceMin: 1` -> Rejected.
8. **ID Poisoning**: Creating `/bookings/../../evil` or 500-char ID -> Rejected by `isValidId()`.
9. **Denial-of-Wallet Oversized String**: Booking `notes` of 10,000 characters -> Rejected by `size() <= 500`.
10. **Array Bombing**: Admin or client passing 500 items into `features` -> Rejected by `size() <= 10`.
11. **Backdated Timestamp Forgery**: Setting `createdAt` to `2020-01-01` -> Rejected by `createdAt == request.time`.
12. **Private Payment Gateway Credential Leak**: Non-admin reading `/admin_settings/payments` -> Rejected.
