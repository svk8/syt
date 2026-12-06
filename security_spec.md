# Security Specification & Payload-First TDD (Stage 6)

## 1. Data Invariants
1. **Strict Owner & Email Verification Gate**: Every read, list, create, update, and delete under `/users/{userId}` requires an authenticated user with `request.auth.token.email_verified == true` and `request.auth.uid == userId`.
2. **PII Isolation**: User PII (`name`, `email`) is stored exclusively in `/users/{userId}/private/profile`, separate from `/users/{userId}`.
3. **Master Gate Integrity**: No subcollection document under `/users/{userId}/...` can be created or mutated unless `/users/{userId}` exists (or is created in the same atomic `writeBatch` via `existsAfter`).
4. **Relational Integrity on Create**: Any `projectId` referenced by a `task` or `stage` (when non-null) must correspond to an existing project under `/users/{userId}/projects/{projectId}` (or created in the same atomic batch).
5. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` can never change after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create and update.
6. **Terminal State Locking**: Once a `task` or `commitment` reaches `status == 'closed'`, client updates are blocked (preventing silent mutation of closed history).
7. **Contour & Financial Stage Safety**: Financial records must declare a valid `contour` (`personal` | `business`), `stageType` (`forecast` | `agreement` | `accrual` | `actual`), finite `amount`, and bounded `currency`.
8. **Shadow-Field & Resource-Exhaustion Protection**: Every `create` validates exact required and allowed keys (`hasAll` + `hasOnly`), every `update` constrains `affectedKeys().hasOnly(...)`, every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string/array enforces `maxLength` / `size()` limits matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Payloads (Must Return PERMISSION_DENIED)
1. **Identity Spoofing (Cross-User Read/Write)**: User B (`uid-b`) writes a task to `/users/uid-a/tasks/task-1` with `ownerId: 'uid-b'` or `ownerId: 'uid-a'`.
2. **Unverified Email Bypass**: User A with `email_verified: false` attempts to create `/users/uid-a/projects/proj-1`.
3. **Shadow Field Injection on Create**: Valid owner sends a `Task` create payload containing an undeclared ghost key `isAdmin: true`.
4. **Shadow Field Injection on Update**: Valid owner updates a `Project` and slips in an undeclared ghost key `overrideLimit: 999999`.
5. **Owner Hijack on Update**: Valid owner attempts to mutate `ownerId` on an existing `FinancialRecord` from `uid-a` to `uid-b`.
6. **Timestamp Forgery**: Valid owner sends `createdAt: "2020-01-01T00:00:00Z"` (not `request.time`) when creating a `Goal`.
7. **ID Poisoning**: Valid owner tries to create a task at `/users/uid-a/tasks/bad..id$with/../../junk` or a 200-char document ID.
8. **String Exhaustion (Denial of Wallet)**: Valid owner submits a `Task` with `title` exceeding `300` characters (`4000` chars).
9. **Unbounded Array Exhaustion**: Valid owner submits a `Project` with `blockers` array containing `50` items (exceeding max `30`).
10. **Orphaned Sub-Resource Creation**: Valid owner attempts to create a `ProjectStage` referencing a non-existent `projectId: "proj-missing"`.
11. **Terminal State Bypass**: Valid owner attempts to mutate `title` or `status` on an existing `Task` whose `resource.data.status == 'closed'`.
12. **Blanket List Scraping**: User B runs a collection `list` query on `/users/uid-a/financialRecords` expecting client-side filtering.
