# Home POC trial handoff

Date prepared: 2026-08-13

This runbook hands the implementation-accepted Home POC to one two-member
Household. Implementation acceptance means the application and automated
acceptance suite are ready for the trial. It does **not** mean the separate
two-week Household validation has passed.

## Provision the fixed Household

1. Configure the deployed application with its durable `DATABASE_URL`, a long
   random `PAYLOAD_SECRET`, and the externally reachable `APP_ORIGIN` and
   `NEXT_PUBLIC_APP_URL`.
2. Generate two different long random access keys. Set them as
   `TRIAL_MEMBER_ALEX_ACCESS_KEY` and `TRIAL_MEMBER_SAM_ACCESS_KEY`. Treat the
   values and the resulting URLs as credentials.
3. Create the first Payload operator at `/admin` if the deployment does not
   already have one. Keep the operator credentials with the operator; neither
   Household member needs or receives them.
4. Run `npm run provision:trial` in the deployed application environment. The
   command prints one product access URL for Alex and one for Sam.
5. Run the command again if the output needs to be recovered. Provisioning is
   repeatable: it retains the same Household, membership, and product-access
   identities instead of creating another trial Household.

The operation also retains a second isolated Household fixture used by the
security acceptance suite. It is not a trial member and receives no product
access URL.

## Distribute and verify access

- Send Alex's URL only to Alex and Sam's URL only to Sam over a private channel.
- Ask each member to open their own URL in the browser they will use during the
  trial. Entry opens the product directly and establishes that member's
  persistent POC session.
- On the Recipe library, verify the member name in the top-right corner. Alex
  must see `Alex`; Sam must see `Sam`.
- Bookmark the product after entry. Do not bookmark or distribute `/admin`, and
  do not give either member the Payload operator credentials.
- If an access URL is exposed, replace that member's environment access key and
  rerun provisioning, then distribute only the newly printed URL.

## Implementation acceptance — recorded separately

Implementation acceptance was completed on 2026-08-13 for issue #29 when the
browser, Household-security, integration, lint, typecheck, build, and React
checks passed. The browser suite runs at a 390 × 844 touch viewport with two
distinct persistent member sessions and deterministic local Source pages. The
automated suite uses its dedicated configured SQLite test databases and does
not call live third-party Sources.

This records software readiness only. The Household validation below remains
pending until real use supplies every dated item.

## Two-week Household validation — pending

Trial start date: ____________________

Trial end date (at least two weeks later): ____________________

### Use on three distinct days

| Distinct day | Date | Member(s) | What was done |
| --- | --- | --- | --- |
| Day 1 |  |  |  |
| Day 2 |  |  |  |
| Day 3 |  |  |  |

### Two complete save-to-judgment loops

A complete loop saves a Source, finds it in the shared Recipe library, opens
the Source, explicitly confirms a Cooking, and chooses or dismisses the
Household judgment.

| Loop | Date | Source | Saver | Cooking confirmer | Judgment or dismissed | Complete |
| --- | --- | --- | --- | --- | --- | --- |
| 1 |  |  |  |  |  | [ ] |
| 2 |  |  |  |  |  | [ ] |

### Cross-member evidence

- [ ] At least one loop above has different people recorded as Saver and
  Cooking confirmer.
- [ ] Both members saw the same resulting Recipe lifecycle and judgment.
- [ ] Any trial friction or unexpected behavior is recorded below.

Notes:

_______________________________________________________________________________

_______________________________________________________________________________

## Validation decision

- [ ] Three distinct use days are recorded.
- [ ] Two complete loops are recorded.
- [ ] At least one loop is cross-member.
- [ ] Product owner reviewed the evidence.

Validation decision date: ____________________

Decision: [ ] accepted  [ ] not accepted  [ ] extend trial

Until all evidence and the decision date are filled in, Household validation is
still pending even though issue #29 is implementation-accepted.
