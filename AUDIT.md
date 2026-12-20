# SIGH audit tracker

Reviewed on 2026-12-19 against commit `9c3740a`. The numbers match the original Ponytail audit. Keep them stable when priorities change. Check a box only after verifying the fix and record the date, commit and evidence beside it.

## Where to start

| Item | Status | Owner feedback or next step |
| --- | --- | --- |
| [#1](#1-login-passwords) | **Contained** | Login fix live, client access blocked and count verified at zero. Historical exposure and account recovery remain open. |
| [#6](#6-destination-federation-approval) and [#7](#7-final-transfer-and-club-membership) | **Frequent production bugs** | The project owner confirms both happen often. Test the full transfer flow together, then reconcile affected records. |
| [#16](#16-database-reads) | **Confirmed performance problem** | The owner confirms this affects real use. Measure document reads before and after the fix. |
| [#17](#17-business-rule-tests) | **Requested improvement** | The owner supports expanding automated tests. Start with the two recurring transfer failures. |
| [#18](#18-athlete-export-and-age-categories) | **Deferred** | The owner wants to remove the `xlsx` dependency later. Keep the current export unchanged for now. |

The review covers source code and repository configuration. Live checks are listed under #1. Incident scope remains unverified. Use synthetic data for tests. Never paste credentials, personal records or document links into this tracker.

## Must fix

### 1. Login passwords

[Login controller](src/dataAccess/controllers/auth.controller.ts) · [Regression tests](tests/auth.test.ts)

Successful logins previously attempted to copy plaintext passwords to Firestore. Firebase Authentication already handles credentials. A successful local test does not establish what older clients saved.

- [x] Remove the password write and Firestore writer import from the login controller.
- [x] Verify successful login with read-only profile access and sign-out for inactive or missing profiles.
- [x] Reviewed deployed Firestore rules on 2026-12-20 UTC. An unrestricted rule allowed public reads and writes. A proposed restriction for `secret` passed 40 simulated checks.
- [x] Deleted documents directly in production `secret` on 2026-12-20 at 01:14 UTC. Aggregate counts went from 1,105 to 0. No password values were inspected. This count does not establish the number of exposed accounts.
- [x] Published Firestore ruleset `7b6e3cf3-f733-4ae4-afeb-d88bb3363fab` on 2026-12-20 UTC. The published rules passed all 40 simulations. Client reads and writes to `secret` and its descendants are blocked. The count remained zero.
- [x] Restricted access to the other collections on 2026-12-20 UTC. Reads and privileged changes go through the `sighData` function. Full athlete records are visible only to CBHG admins, the athlete, and the admins of the athlete's club and federation. Active members keep limited directory and feed views. Functions, Hosting and `firestore.rules` were deployed in that order. Six emulator tests passed. After release, anonymous reads returned 403 for every collection except `public/teams`.
- [ ] Review the admin roster. Existing active roles were kept: 3 CBHG, 27 club and 10 federation admins. Earlier rules let users edit their own profiles, so an authorized person must confirm each role. The new rules block self-promotion.
- [x] Released `8a021d3` on 2026-12-20 UTC using Firebase CLI. Both Hosting domains served HTML and JavaScript identical to the tested build. The published rules deny legacy writes from cached clients in simulation. All 40 checks passed after deployment and the document count remained zero.
- [ ] Have an authorized administrator assess affected accounts, access history, backups and exports without copying plaintext into logs or tickets. Document the response using counts and dates only.
- [ ] Coordinate password resets and session revocation for affected accounts. Verify completion and record the release reference here.

### 2. Administrative account creation

- [x] Deployed on 2026-12-20 UTC: `createUser` requires a valid ID token from an active CBHG admin, and the server assigns the role and organization. An anonymous request returned 401.
- [ ] Verify the caller's identity and administrative rights in the [Cloud Function](functions/src/index.ts). Accept only allowed profile fields and assign permitted roles server-side. Verify anonymous and unauthorized requests create neither an account nor a profile.

### 3. Private uploads

- [x] Clients cannot read or delete private files. Deployed on 2026-12-20 UTC. The `sighData` `file` action checks the caller against the owning record and returns the file. It accepts old links and new paths, and rejects a path outside the record's folder. New uploads save the storage path. Uploads are limited to PDF, JPEG, PNG or WebP under 5 MB (images only for logos and avatars). Club, federation, committee and official files have separate paths per record. Emulator tests: 17 passed. After release, anonymous listing and uploads returned 403.
- [ ] **Interim rules are live.** Athletes can write only under their own user ID, but organization folders require only a login. The full rules ([storage.full.rules](storage.full.rules)) need the project owner to grant the Storage service agent `service-484419594492@gcp-sa-firebasestorage.iam.gserviceaccount.com` the role **Firebase Rules Firestore Service Agent**. On 2026-12-20 the role was missing, and the CLI account cannot change IAM. After the grant, copy `storage.full.rules` to `storage.rules`, deploy, and test one upload while logged in.
- [ ] Revoke the download tokens of existing private files, so that old links stop working. Keep the tokens of logos and avatars. Run a dry run with counts only first.
- [ ] Test while logged in: upload and open an athlete document, a transfer receipt and a club document.

### 4. Athlete report privacy

- [x] The report uses the `report` action, which returns only athletes the caller manages. Deployed on 2026-12-20 UTC.
- [ ] Scope the [report query](src/dataAccess/hooks/athlete/useGetAthletesReport.ts) before data reaches the [report page](src/pages/Athletes/Report/index.tsx). Enforce the same access in Firestore. Verify a club receives only its authorized athletes and fields, even before the profile finishes loading.

### 5. Local Firebase isolation

- [ ] Wire [development connections](src/app/FirebaseConfig/index.tsx) to the emulators and use a separate project for tests. Reconcile [Firestore rules](firestore.rules) with the deployed policy before referencing them in [Firebase configuration](firebase.json). Verify a local registration never contacts production.

### 6. Destination federation approval

**Owner-confirmed frequent production bug.** In a transfer between federations, the destination federation's decision changes the destination club's status. The federation step stays pending.

- [ ] Correct the [approval handler](src/pages/Transfer/ApprovalWorkflow/index.tsx) to update `destinationFederationStatus`. Test approval and rejection with two different federations and verify the club's decision stays unchanged. Retest transfers within one federation.

### 7. Final transfer and club membership

**Owner-confirmed frequent production bug.** The [workflow](src/pages/Transfer/ApprovalWorkflow/index.tsx) saves `Status.ACTIVE` (`Ativo`), while the [controller](src/dataAccess/controllers/transfer.controller.ts) checks for `Aprovado`. An approved athlete can stay with the old club.

- [ ] Use the shared status value. Update the transfer, athlete, both club rosters and `transfering` flag in one transaction. Verify a repeated approval has no additional effect.
- [ ] Identify historical mismatches in a read-only review. Check each athlete's latest approved move before any repair. Review the proposed changes before writing records.

### 8. Transfer receipt collisions

- [x] The transfer ID is allocated before upload, and the backend checks the receipt path. Deployed on 2026-12-20 UTC.
- [ ] Allocate the [transfer ID](src/pages/Transfer/useTransfer.tsx) before uploading receipts. Use it for the storage path and saved record. Verify two transfers by the same athlete retain distinct receipts.

### 9. False success after a failed transfer

- [x] Submission errors now reach the request page. Deployed on 2026-12-20 UTC.
- [ ] Propagate [submission failures](src/pages/Transfer/useTransfer.tsx) to the [request page](src/pages/Transfer/Request/index.tsx). Simulate failed uploads and database writes. Show one error, keep the form open and never show success after failure.

### 10. Rejection retains a federation approval

- [ ] Fix the duplicated club reset in [athlete approval](src/pages/AthleteApproval/Details/index.tsx). Clear all three decisions on rejection. Verify resubmission requires all three approvals again.

### 11. Inconsistent athlete approvals

- [ ] Make [approval writes](src/dataAccess/controllers/athlete.controller.ts) atomic across the approval, user, team roster and total count. Test two simultaneous approvals and a retry. The total must increase exactly once.

### 12. Profile edits overwrite newer changes

- [ ] Restrict [profile updates](src/pages/Athletes/useAthlete.ts) to changed fields and protect administrative fields in database rules. Test that saving an old profile form preserves a recent club or status change.

### 13. Staff identification files collide

- [x] Committee members and officials now upload to `technicalComittee/{club}/{id}` and `technicalOfficers/{id}`. The officer form no longer overwrites the document number with the file. Deployed on 2026-12-20 UTC. Files uploaded before this date still share one path.
- [ ] Give [committee members](src/dataAccess/controllers/technicalComittee.controller.ts) and [officials](src/pages/TechnicalOfficers/useCreateTechnicalOfficer.ts) separate upload paths per record. Keep the document number separate from the file and store only the file reference. Test two people from the same organization.

### 14. Athlete document validation

- [ ] Correct the [upload check](src/pages/Athletes/Register/DocumentationUpload/index.tsx) to accept a saved document or a new upload. Test a first-time user with no documents, a returning user and a replacement upload.

## Should fix

### 15. Duplicate or incomplete registrations

- [ ] Enforce CPF and registration number uniqueness during [registration](src/dataAccess/controllers/athlete.controller.ts). Create related records together and recover from a failed profile write. Test concurrent sign-ups with the same CPF and a retry after interruption.

### 16. Database reads

**Owner-confirmed performance problem.** [Athlete lists](src/dataAccess/controllers/athlete.controller.ts) repeat club lookups. [Transfer lookups](src/services/joinTransfers.ts) request four or five related records per transfer.

- [ ] Measure reads and elapsed time for a representative list. Paginate results, fetch each distinct related record once per page and index records by ID. Repeat the same measurement and record the difference.

### 17. Business rule tests

**Owner-supported improvement.** [Form field tests](tests/fields.test.ts) and [login tests](tests/auth.test.ts) cover only a small part of the application.

- [ ] Add regression cases for #6 and #7 first, then #8–#11. Use Firebase emulators with synthetic accounts to verify permissions and failure handling in CI.

### 18. Athlete export and age categories

**Deferred by owner.** [The export](src/pages/Athletes/Report/index.tsx) passes a club object to the spreadsheet writer. [Age categories](src/services/defineAthleteCategory.ts) leave ages 18 and 21 undefined.

- [ ] Remove the `xlsx` package and its lockfile entry after choosing the replacement format. Verify the report opens correctly and preserves Portuguese accents, leading zeros, column order and the authorized athlete list.
- [ ] Export the club name and verify it in the downloaded file.
- [ ] Confirm category cutoffs with the federation and test ages 17 through 22.

### 19. Deployment credentials

On 2026-12-20 UTC the [GitHub Actions build](https://github.com/cbhg-tech/sigh-front/actions/runs/50564133062) passed, but Firebase Hosting rejected the deployment credential with HTTP 401. The direct CLI release succeeded. Automated deployment still needs repair.

- [ ] Replace the [Functions key file](functions/src/index.ts) with runtime credentials. Replace the [CI token](.github/workflows/deploy-firebase-merge.yml) with short-lived credentials and pin action versions. Verify deployment in a non-production project.

## Nice to have

### 20. Duplicate data access code

- [ ] Recheck references to the [four older transfer hooks](src/dataAccess/hooks/transfer), retire unused [controller methods](src/dataAccess/controllers/transfer.controller.ts) and merge the duplicate [athlete list methods](src/dataAccess/controllers/athlete.controller.ts). Keep the active transfer update path. Verify lists, reports and approvals still work.
