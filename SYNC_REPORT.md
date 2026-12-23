# Upstream sync assessment — 2026-12-19

This is a review branch, not a deployment approval. Frontend and database integration limitations are listed below. No push, migration, production access, or database setting change was performed.

## Revisions and counts

- Branch: `sync/upstream-1219`.
- Fork default branch: `develop` (`46b3597286adf39f2c46a5234c2e098a7ee2c5e7`); the fork has no `main` branch.
- Initial checkout: `dev-dues`, `9cac254`. It contains the default branch plus 285 commits. Created the sync branch at fork `develop`, fast-forwarded to the initial checkout to retain every local patch, then merged upstream.
- Upstream: BrainWise-DEV/POSNext `develop`, `2ae8f01`; fetched using `git fetch https://github.com/BrainWise-DEV/POSNext develop` and pinned in `refs/posnext-sync/upstream` before fetching the fork default branch.
- Initial divergence: **136 fork-only / 341 upstream-only commits**, including merges. All fork commits remain ancestors of the result.
- Upstream includes PR #448 (`e4bf8f3`), PR #449 (`7933168`), and the later checkout reliability and cashier-permission fixes through #456.
- Existing uncommitted `POS/components.d.ts` NumberPad registration was saved separately and will remain uncommitted after delivery.

## Upstream classification

Labels overlap: a bug fix can also affect schema or checkout performance. Each of the 341 commits is listed in the appendix. Labels are a conservative subject/path triage, not a claim that every commit was independently behavior-tested. Merge labels include changed paths against their parents; maintenance includes documentation and merges without a feature/fix subject.

| Label | Commits |
|---|---:|
| bug fix | 173 |
| feature | 94 |
| maintenance/docs/merge | 40 |
| perf/deadlock | 17 |
| risky: schema/patch/API/accounting | 161 |

## Changes expected to improve checkout

- `SkipIfBusyMutex` drops duplicate in-flight submissions instead of queueing another sale after completion (#448). Timeouts release the gate; request IDs and outcome recovery protect subsequent retries.
- `retryOnDeadlock.js` and `checkoutErrors.js` distinguish retryable lock failures, rollback, and unknown outcomes. Retry the whole failed request only for a recognized lock error.
- `submitRequestId.js`, checkout attempt persistence, cross-tab guards, and server sync records retain the checkout identity across timeout/retry. Draft keys reuse a cart draft when the endpoint receives the key.
- `invoices.py` uses a slim draft response and submits a saved draft by name. It avoids resaving the draft before submit, reducing duplicate ERPNext validation, queries, and time holding locks. Coupon usage is recorded after submit rather than holding its row during the whole operation.
- Current locking reads and reservation handling reduce stale reads and duplicate reservation races; lock errors are re-raised rather than swallowed by optional accounting/wallet handlers.
- `perf.py` records stage timings; `diagnostics.py` logs lock context and provides `db_report`. These were inspected, not run against a database. No measured latency/deadlock reduction is claimed here.

## Conflict resolutions and fork preservation

50 paths conflicted. The merge was retried with `-Xignore-space-change` to reduce whitespace noise; every remaining conflicted path is listed below. Python/JSON and Vue syntax checks were used to catch invalid indentation or template structure produced by overlapping edits.

- Checkout: keep upstream submit gate, retries, stable IDs, draft lifecycle, and server transaction path. Retain the fork default-customer cache and offline fallback, valuation data, legacy pricing-rule list normalization, old invoice pagination arguments, and invoice-envelope offline/authorization/return-credit controls.
- Phone: retain NumberPad, phone focus gates and camera/IMEI handling, quick-cash and cash-loan controls, Arabic labels/receipt number formatting, small-screen tap targets, cart balance display, and post-sale navigation. Successful sales clear serials without returning sold devices to cache. New serial-picker programmatic focus is gated on desktop eligibility.
- `InvoiceCart.vue`, `EditItemDialog.vue`, and `ShiftHistoryDialog.vue`: retain complete fork implementations because upstream rewrote interdependent UI/template state. Other conflicted Vue files retain fork conflicting hunks and upstream nonconflicting changes, with missing imports/state reconciled. This deliberately does **not** enable all upstream cart/wallet/redesigned editing/history UI features.
- Expenses: retain the fork expense API, dialog, report Python, and its tests, plus upstream's Journal Entry permission filter required by its role fixtures. Retain loan reconciliation in closing shifts, credit balance, and partial payments. Upstream expense attachments/cancellation/offline UI enhancements conflicting with these contracts are deferred.
- Pricing: restore the fork pricing override module, monkey patches, Promotional Scheme field definition, client scripts, document hooks, and Min/Max ranking pass that upstream removed during its optional promotions-app split.
- Schema: union upstream and fork custom fields and field orders, giving fork values priority for matching fields. Keep fork shift loan/expense fields and settings. This requires a reviewed migration on a disposable development site; schema union alone does not establish accounting compatibility.
- Arabic: merge CSV rows by source **and context**, retain fork translations for existing keys, and add translations for remaining literals in the merged frontend.
- Toasts: upstream latest-toast replacement plus fork duration/action options; held-sale test mocks updated for the newly imported serial-store dependency and optional coupon payload.

| Conflicted path | Resolution family |
|---|---|
| `POS/components.d.ts` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/ShiftClosingDialog.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/common/POSFooter.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/common/Toast.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/pos/POSHeader.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/sale/BatchSerialDialog.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/sale/CouponDialog.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/sale/CreateCustomerDialog.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/sale/DraftInvoicesDialog.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/sale/EditItemDialog.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/sale/ExpenseDialog.vue` | fork expense contract retained |
| `POS/src/components/sale/InvoiceCart.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/sale/InvoiceHistoryDialog.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/sale/ItemSelectionDialog.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/sale/ItemsSelector.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/sale/PaymentDialog.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/sale/ReturnInvoiceDialog.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/sale/ShiftHistoryDialog.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/components/settings/POSSettings.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/composables/useInvoice.js` | upstream checkout with legacy compatibility |
| `POS/src/composables/useSearchInput.js` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/composables/useToast.js` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/pages/POSSale.vue` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/stores/posCart.js` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/stores/posDrafts.js` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/stores/posSettings.js` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/stores/posShift.js` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/stores/posSync.js` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/stores/posUI.js` | fork conflicting behavior retained; reconcile upstream additions |
| `POS/src/utils/printInvoice.js` | fork conflicting behavior retained; reconcile upstream additions |
| `pos_next/api/bootstrap.py` | fork conflicting behavior retained; reconcile upstream additions |
| `pos_next/api/constants.py` | fork conflicting behavior retained; reconcile upstream additions |
| `pos_next/api/credit_sales.py` | fork conflicting behavior retained; reconcile upstream additions |
| `pos_next/api/expenses.py` | fork expense contract retained |
| `pos_next/api/invoices.py` | upstream checkout with legacy compatibility |
| `pos_next/api/partial_payments.py` | fork conflicting behavior retained; reconcile upstream additions |
| `pos_next/api/test_expenses.py` | fork expense contract retained |
| `pos_next/api/test_product_management.py` | fork conflicting behavior retained; reconcile upstream additions |
| `pos_next/pos_next/custom/journal_entry.json` | settings/schema union |
| `pos_next/pos_next/custom/pos_profile.json` | settings/schema union |
| `pos_next/pos_next/doctype/pos_closing_shift/pos_closing_shift.json` | settings/schema union |
| `pos_next/pos_next/doctype/pos_closing_shift/pos_closing_shift.py` | fork conflicting behavior retained; reconcile upstream additions |
| `pos_next/pos_next/doctype/pos_closing_shift/test_pos_closing_shift.py` | fork conflicting behavior retained; reconcile upstream additions |
| `pos_next/pos_next/doctype/pos_closing_shift_expense/pos_closing_shift_expense.json` | settings/schema union |
| `pos_next/pos_next/doctype/pos_settings/pos_settings.json` | settings/schema union |
| `pos_next/pos_next/doctype/pos_settings/pos_settings.py` | fork conflicting behavior retained; reconcile upstream additions |
| `pos_next/pos_next/report/pos_expense_report/pos_expense_report.js` | fork expense contract retained |
| `pos_next/pos_next/report/pos_expense_report/pos_expense_report.json` | settings/schema union |
| `pos_next/pos_next/report/pos_expense_report/pos_expense_report.py` | fork expense contract retained |
| `pos_next/translations/ar.csv` | source/context union; fork wording wins |

## Raff compatibility

Audit covers runtime Python files under `apps/raff/raff`, including `api/pos_overrides.py`, `hooks.py`, customer balance, refunds, and shift cash. AST resolution follows module imports and re-exports; direct non-dynamic calls were bound to post-merge signatures without importing Frappe or connecting to a site. All 51 referenced callable endpoints/helpers exist, and all 50 direct calls accept their supplied arguments. Annotations on invoice endpoints are non-breaking; wallet balance adds an optional `pos_profile` parameter. This is static signature compatibility, not end-to-end certification.

| Function / endpoint | Post-merge signature | Signature result | Raff source |
|---|---|---|---|
| `pos_next.api.bootstrap.get_initial_data` | `function` | compatible | api/pos_overrides.py:1843, hooks.py:512 |
| `pos_next.api.cash_loans.get_customer_loans` | `customer, company=None` | compatible | api/customer_balance.py:224 |
| `pos_next.api.cash_loans.get_shift_cash_loans` | `pos_opening_shift` | compatible | shift_cash.py:341 |
| `pos_next.api.credit_sales._validate_and_lock_advance_credit` | `payment_entry_name, amount_to_redeem, customer, company` | compatible | api/pos_overrides.py:1125 |
| `pos_next.api.credit_sales._validate_and_lock_invoice_credit` | `invoice_name, amount_to_redeem, customer, company` | compatible | api/pos_overrides.py:1127 |
| `pos_next.api.credit_sales.get_available_credit` | `customer, company, pos_profile=None` | compatible | api/customer_balance.py:319, api/customer_balance.py:332, api/customer_balance.py:430, hooks.py:497 |
| `pos_next.api.credit_sales.get_customer_balance` | `customer, company=None` | compatible | hooks.py:496 |
| `pos_next.api.credit_sales.redeem_customer_credit` | `invoice_name, customer_credit_dict` | compatible | api/customer_balance.py:441, hooks.py:498 |
| `pos_next.api.customer_dues._get_loan_outstanding_by_customer` | `company=None` | compatible | api/pos_overrides.py:30 |
| `pos_next.api.customer_dues.get_credit_customers_summary` | `pos_profile=None, company=None` | compatible | hooks.py:494 |
| `pos_next.api.customer_dues.get_customer_due_statement` | `customer, pos_profile=None, company=None, limit=100` | compatible | api/pos_overrides.py:160, hooks.py:501 |
| `pos_next.api.expenses._coerce_account_name` | `account` | compatible | api/pos_overrides.py:80 |
| `pos_next.api.expenses.create_pos_expense` | `pos_opening_shift, pos_profile, expense_account, amount, mode_of_payment, employee=None, remarks=None` | compatible | api/pos_overrides.py:86, hooks.py:482 |
| `pos_next.api.expenses.get_expense_dialog_data` | `pos_profile, pos_opening_shift` | compatible | api/pos_overrides.py:67, hooks.py:481 |
| `pos_next.api.expenses.get_pos_expenses` | `pos_opening_shift` | compatible | shift_cash.py:323 |
| `pos_next.api.expenses.validate_open_shift` | `pos_opening_shift, pos_profile` | compatible | api/pos_overrides.py:79 |
| `pos_next.api.invoices._filter_fully_returned` | `invoices` | compatible | api/pos_overrides.py:1255, api/pos_overrides.py:1327, api/pos_overrides.py:1338, api/pos_overrides.py:1385 |
| `pos_next.api.invoices._remap_foreign_payment_modes` | `payments_data, current_profile, original_profile` | compatible | refunds.py:346 |
| `pos_next.api.invoices.get_returnable_invoices` | `limit=50, pos_profile=None` | compatible | hooks.py:502 |
| `pos_next.api.invoices.prepare_return_invoice` | `invoice_name, pos_opening_shift=None` | compatible | api/pos_overrides.py:189, hooks.py:493, tests/shift_pins_base.py:308, tests/shift_pins_base.py:309 |
| `pos_next.api.invoices.search_invoice_by_number` | `search_term, pos_profile=None` | compatible | hooks.py:503 |
| `pos_next.api.invoices.submit_invoice` | `invoice: str \| dict \| None=None, data: str \| dict \| None=None` | compatible | api/pos_overrides.py:1087, api/pos_overrides.py:1131, api/pos_overrides.py:599, hooks.py:488 |
| `pos_next.api.invoices.update_invoice` | `data: str \| dict` | compatible | api/pos_overrides.py:921, hooks.py:487 |
| `pos_next.api.items._build_item_base_conditions` | `pos_profile_doc, item_group=None, brand=None, exclude_variants=True, exclude_templates=False, hide_unavailable=False, warehouse=None` | compatible | api/pos_overrides.py:1459 |
| `pos_next.api.items.get_item_details` | `item_code, pos_profile, customer=None, qty=1, uom=None` | compatible | api/pos_overrides.py:1553, hooks.py:508 |
| `pos_next.api.items.get_item_groups` | `pos_profile` | compatible | api/pos_overrides.py:1725, hooks.py:504 |
| `pos_next.api.items.get_items` | `pos_profile, search_term=None, item_group=None, start=0, limit=20, include_variants=0, show_variants_as_items=0, brand=None` | compatible | api/pos_overrides.py:1529, hooks.py:505 |
| `pos_next.api.items.get_items_bulk` | `pos_profile, item_groups=None, start=0, limit=2000, include_variants=0, show_variants_as_items=0` | compatible | api/pos_overrides.py:1542, hooks.py:506 |
| `pos_next.api.items.get_items_count` | `pos_profile, item_group=None, brand=None, include_variants=0, show_variants_as_items=0` | compatible | hooks.py:507 |
| `pos_next.api.items.search_by_barcode` | `barcode, pos_profile` | compatible | api/pos_overrides.py:1632, api/pos_overrides.py:1642, api/pos_overrides.py:1683, hooks.py:509 |
| `pos_next.api.localization.get_app_translations` | `function` | compatible | hooks.py:479 |
| `pos_next.api.pos_profile.get_pos_profile_data` | `pos_profile` | compatible | api/pos_overrides.py:1769, hooks.py:510 |
| `pos_next.api.pos_profile.get_pos_profiles` | `function` | compatible | api/pos_overrides.py:1868, hooks.py:480 |
| `pos_next.api.pos_profile.get_pos_settings` | `pos_profile` | compatible | api/pos_overrides.py:1862, hooks.py:514 |
| `pos_next.api.pos_profile.get_receivable_accounts` | `pos_profile` | compatible | api/pos_overrides.py:1804, hooks.py:515 |
| `pos_next.api.shifts.check_opening_shift` | `user=None` | compatible | api/pos_overrides.py:1981, hooks.py:517 |
| `pos_next.api.shifts.create_opening_shift` | `pos_profile, company, balance_details` | compatible | api/pos_overrides.py:1896, hooks.py:492, tests/shift_pins_base.py:119 |
| `pos_next.api.shifts.get_closing_shift_data` | `opening_shift` | compatible | hooks.py:520, shift_cash.py:152 |
| `pos_next.api.shifts.submit_closing_shift` | `closing_shift` | compatible | api/pos_overrides.py:1963, hooks.py:521, tests/shift_pins_base.py:75 |
| `pos_next.api.wallet.get_customer_wallet_balance` | `customer, company=None, exclude_invoice=None, pos_profile=None` | compatible | api/customer_balance.py:172, api/customer_balance.py:183, hooks.py:500 |
| `pos_next.api.wallet.get_wallet_amount_from_payments` | `payments` | compatible | api/customer_balance.py:201 |
| `pos_next.api.wallet.get_wallet_info` | `customer, company, pos_profile=None` | compatible | api/pos_overrides.py:1151, hooks.py:499 |
| `pos_next.overrides.sales_invoice._get_post_change_gl_entries_setting` | `function` | compatible | refunds.py:193 |
| `pos_next.pos_next.doctype.pos_closing_shift.pos_closing_shift.get_payments_entries` | `pos_opening_shift` | compatible | api/pos_overrides.py:2002, hooks.py:519, shift_cash.py:354 |
| `pos_next.pos_next.doctype.pos_closing_shift.pos_closing_shift.get_pos_invoices` | `pos_opening_shift, doctype=None` | compatible | api/pos_overrides.py:1994, hooks.py:518 |
| `pos_next.pos_next.doctype.pos_closing_shift.pos_closing_shift.make_closing_shift_from_opening` | `opening_shift` | compatible | hooks.py:523 |
| `pos_next.pos_next.doctype.pos_closing_shift.pos_closing_shift.submit_closing_shift` | `closing_shift` | compatible | hooks.py:522, tests/shift_pins_base.py:78 |
| `pos_next.pos_next.doctype.pos_settings.pos_settings.get_pos_settings` | `pos_profile` | compatible | api/pos_overrides.py:1857, hooks.py:513 |
| `pos_next.services.barcode.resolve_barcode` | `barcode: str, pos_profile: str` | compatible | api/pos_overrides.py:1577 |
| `pos_next.test_promotions.submit_invoice` | `invoice: str \| dict \| None=None, data: str \| dict \| None=None` | compatible | hooks.py:491 |
| `pos_next.test_promotions.update_invoice` | `data: str \| dict` | compatible | hooks.py:490 |

### Remaining Raff behavior / deployment risks

1. **Location rename breaks existing Raff integration assumptions.** Upstream patch `v2_4_0.rename_locations_doctypes` copies/retires `Governorate`/`District` and changes Customer links to `POS Governorate`/`POS District`. Raff `customer_setup.py` still seeds `Governorate`, and `permissions.py` still grants reads to the old names. Raff needs corresponding setup/permission changes before adopting this migration. Those files were not edited.
2. **Draft-stage reuse is filtered by Raff.** `raff.api.pos_overrides._invoice_payload` allows DocType fields and a small explicit control-field set; `draft_key` is absent. Calls through the update override therefore lose upstream's draft reuse key. Submit `client_request_id` in `data` is retained, but duplicate draft creation and avoidable series locks can remain through this override. Extending Raff's control-field allowlist needs its own review.
3. **Runtime permission changes require real tests.** Upstream submits with the caller's permissions and adds authorization gates and cashier fixtures. Raff's custom roles, refunds, late/offline sales, credit redemption and shift closing were not exercised on a migrated database. Existence/signatures do not prove these flows work.
4. **Slim draft response differs from the old full document.** Raff's update/refund check uses the returned name and reloads paid amount from the database, and its submit wrapper reloads the saved draft; those uses remain structurally compatible. Other consumers relying on full `update_invoice` documents need review.
5. The fork expense implementations intentionally supersede overlapping upstream expense features. Upstream integrations expecting the new attachment/cancellation endpoints need separate reconciliation. No changes were made to Raff itself.

## Verification

FINAL_TEST_RESULTS_PLACEHOLDER

## Migration review inventory

New/changed patches include location renaming, authorization-gate rehoming, POS-expense cancellation defaults, and removal of custom Company fields. New authorization DocTypes/custom fields, optional integration registration, wallet/loyalty fields, Sales Person commission data, and expanded cashier/manager/Customer/POS User permissions affect runtime behavior. `pos_next/install.py` now preserves/restores standard permissions around migrate. Do not treat merging source as applying these changes to any site.

## Fork-only commits (initial `git log upstream..HEAD`)

- `9cac254 Merge branch 'feat/phone-numpad' into dev-dues`
- `8429cf6 Merge branch 'feat/phone-scanbeep' into dev-dues`
- `befacc8 feat(pos): trial number keypad in the quantity window on phones`
- `d2bb71d feat(pos): scanner beep on scan; «صوت المسح» switch`
- `258fe78 Merge remote-tracking branch 'upstream/prod-sync' into dev-dues`
- `b035c99 Merge pull request #59 from NotAbdelrahmanelsayed/feat/phone-nofocus2`
- `ca50d7f fix(pos): phones never focus an input by themselves`
- `e330859 Merge remote-tracking branch 'upstream/prod-sync' into dev-dues`
- `11e3507 Merge pull request #58 from NotAbdelrahmanelsayed/feat/phone-cartdebt`
- `3037c23 feat(pos): cart shows the customer's debt («عليه» / «له»)`
- `a6c95da Merge remote-tracking branch 'upstream/prod-sync' into dev-dues`
- `fb79c70 feat(pos): «ديون العملاء» in the cashier menu`
- `4d200c9 Merge pull request #56 from NotAbdelrahmanelsayed/feat/phone-footer`
- `b782272 chore(footer): Powered by Raff, with a source code link`
- `b74bf49 Merge pull request #55 from NotAbdelrahmanelsayed/feat/phone-profname`
- `f977c84 fix(header): POS header shows the branch name, not the POS Profile name`
- `8628140 Merge pull request #54 from NotAbdelrahmanelsayed/feat/phone-retpolish`
- `557452f fix(return): return dialog fits phones, clear Arabic count and toast`
- `178a5e8 Merge pull request #53 from NotAbdelrahmanelsayed/feat/phone-menuclose`
- `89c5e4e fix(pos): cashier menu closes on outside tap and Escape`
- `1ffe87a Merge pull request #52 from NotAbdelrahmanelsayed/feat/phone-offbanner`
- `8515278 feat(pos): clear Arabic offline label with waiting count; one toast when offline sales are sent`
- `647f652 Merge pull request #51 from NotAbdelrahmanelsayed/feat/phone-closepol`
- `69108c6 fix(pos): close-shift amounts LTR + scroll into view; phone toasts above pay bar`
- `b359530 Merge pull request #50 from NotAbdelrahmanelsayed/feat/phone-imeione`
- `8e58e85 feat(pos): pre-select the only free IMEI and confirm device added`
- `284dcb0 Merge pull request #49 from NotAbdelrahmanelsayed/feat/phone-imeifix`
- `b1fab0d fix(imei): no item code in the IMEI picker, 44px on phones, warn when a scanned device is already in the cart`
- `8c32e1c Merge pull request #48 from NotAbdelrahmanelsayed/feat/phone-polish2`
- `4506c24 merge prod-sync`
- `b11019b fix(phone): recent-sale cards fit text, payment button not cut, owner-only shift history shows only the message`
- `6aa6fa3 Merge pull request #47 from NotAbdelrahmanelsayed/feat/phone-srchfix`
- `358805b fix(search): Enter on a typed name keeps the list; 2-line names on phones`
- `ea9d107 Merge pull request #46 from NotAbdelrahmanelsayed/feat/phone-reprint`
- `872e1a9 merge prod-sync`
- `e96bd42 feat(return): reprint a receipt from recent sales; 44px checkbox`
- `11e5f26 Merge pull request #45 from NotAbdelrahmanelsayed/feat/phone-shistfix`
- `674e6f6 fix(shifts): shift history in Arabic, owner-only message, 44px on phones`
- `a99b88e Merge pull request #44 from NotAbdelrahmanelsayed/feat/phone-retfix2`
- `6b5e99d fix(return): phone item card total no longer overlaps unit price; hide empty status pill`
- `3477f8b Merge pull request #43 from NotAbdelrahmanelsayed/feat/phone-retfix`
- `260c898 Merge remote-tracking branch 'upstream/prod-sync' into feat/phone-retfix`
- `521cb3e fix(phone): return screen sticky refund footer, 44px controls, no walk-in credit`
- `79be327 Merge pull request #42 from NotAbdelrahmanelsayed/feat/phone-payfix`
- `b1ce091 fix(phone): payment dialog Arabic overpay prompt, no emoji, one-line totals`
- `35bf9ed Merge pull request #41 from NotAbdelrahmanelsayed/feat/phone-posbits`
- `f575435 fix(phone): 44px POS top-bar icons and toast close, return button with items`
- `af709ab Merge pull request #40 from NotAbdelrahmanelsayed/feat/phone-posjump`
- `dc15794 fix(pos): phone e-balance bar stays in one place; short success toast`
- `a2a93ea Merge pull request #39 from NotAbdelrahmanelsayed/feat/phone-retcodes`
- `eb85d68 fix(pos): return search filters the list and hides invoice codes`
- `322cac4 Merge pull request #38 from NotAbdelrahmanelsayed/feat/phone-heldsync`
- `3c41537 fix(pos): resuming a held sale removes it from the held list`
- `b95e781 Merge pull request #37 from NotAbdelrahmanelsayed/feat/phone-postoast`
- `62fdd7e fix(pos): no repeated word in sale toast, short phone search hint`
- `053abef Merge pull request #36 from NotAbdelrahmanelsayed/feat/phone-shiftnames`
- `b689ac1 merge prod-sync`
- `3bd8b6c fix(phone): branch names instead of profile codes in shift screens`
- `5bc7d36 Merge pull request #35 from NotAbdelrahmanelsayed/feat/phone-heldbadge`
- `9d25961 feat(phone): held sales button with count in the tab bar`
- `e18293b Merge pull request #34 from NotAbdelrahmanelsayed/feat/phone-catpills`
- `13b88ec fix(phone): 44px category chips with readable text`
- `3198289 Merge pull request #33 from NotAbdelrahmanelsayed/feat/phone-custform`
- `5a7a1e4 Merge prod-sync into feat/phone-custform`
- `80a75a4 feat(phone): custform`
- `31c0578 Merge pull request #32 from NotAbdelrahmanelsayed/feat/phone-shiftwords`
- `52a07ac feat(phone): shiftwords`
- `5b7c7ef Merge pull request #31 from NotAbdelrahmanelsayed/feat/phone-toastpos2`
- `8fd8dbf feat(phone): toastpos2`
- `3492d3e Merge pull request #30 from NotAbdelrahmanelsayed/feat/phone-imeifast`
- `8c1f660 Merge prod-sync into feat/phone-imeifast`
- `b8036d6 Merge pull request #29 from NotAbdelrahmanelsayed/feat/phone-holdwords`
- `a82759d Merge pull request #28 from NotAbdelrahmanelsayed/feat/phone-toastpos`
- `1588117 feat(phone): imeifast`
- `7c3a1fd feat(phone): holdwords`
- `f5707ae feat(phone): toastpos`
- `c3ff512 Merge pull request #27 from NotAbdelrahmanelsayed/feat/phone-tinytaps2`
- `6377f3e feat(phone): 44px toast close, clear and customer buttons`
- `6a5984b Merge pull request #26 from NotAbdelrahmanelsayed/feat/phone-lastreturn`
- `2a77ddf Merge prod-sync into feat/phone-lastreturn`
- `3a70147 Merge pull request #25 from NotAbdelrahmanelsayed/feat/phone-smalltaps`
- `a906830 feat(phone): lastreturn`
- `e2d6320 feat(phone): smalltaps`
- `edc3f98 Merge pull request #24 from NotAbdelrahmanelsayed/feat/phone-no-autofocus`
- `2ab7c45 Merge prod-sync into feat/phone-no-autofocus`
- `981a5e0 fix(pos): no automatic search focus on phones`
- `1bcd1ac Merge pull request #23 from NotAbdelrahmanelsayed/feat/phone-cartcash`
- `fbeda7c Merge prod-sync`
- `b2cc23f feat(pos): one-tap cash pay in the phone cart tab`
- `a9c3a00 Merge pull request #22 from NotAbdelrahmanelsayed/feat/phone-toastno`
- `eb5492e fix(pos): short invoice number in the sale toast`
- `510cdd6 Merge pull request #21 from NotAbdelrahmanelsayed/feat/phone-qtytap`
- `41e5de5 fix(pos): phone cart qty box 48px and selects on focus`
- `e25d6ef Merge pull request #20 from NotAbdelrahmanelsayed/feat/phone-returnpick`
- `3190cb0 feat(pos): returns pre-tick a single-line invoice, bigger tap rows`
- `468e260 Merge pull request #19 from NotAbdelrahmanelsayed/feat/phone-closefooter`
- `339c2d0 Merge pull request #18 from NotAbdelrahmanelsayed/feat/phone-paypick`
- `a2738d9 fix(pos): close-shift buttons always visible on phones`
- `0ce9446 feat(pos): one-tap non-cash payment from «دفع آخر»`
- `a7d1972 Merge pull request #17 from NotAbdelrahmanelsayed/feat/phone-fewer-taps`
- `bea7658 Merge prod-sync into feat/phone-fewer-taps`
- `8bbc734 feat(pos): fewer taps on phones — no success modal, full item names, unclipped total`
- `a022b89 Merge pull request #16 from NotAbdelrahmanelsayed/fix/phone-customer-default`
- `acb373b fix(pos): one default customer; clear returns to it; obvious «اختر عميل»`
- `719559c Merge pull request #15 from NotAbdelrahmanelsayed/feat/phone-compact-cart`
- `d9e784b feat(pos): compact cart lines on phones`
- `95ee082 Merge pull request #14 from NotAbdelrahmanelsayed/feat/phone-list-back-to-items`
- `2023254 feat(pos): phones return to items after a sale and use list view`
- `0c002c3 Merge pull request #13 from NotAbdelrahmanelsayed/feat/phone-pay-bar`
- `f92f688 feat(pos): add 'other payment' button to phone sale bar`
- `0a9b97f Merge pull request #12 from NotAbdelrahmanelsayed/fix/phone-close-shift`
- `4349fa9 fix(pos): cash first and idle methods collapsed in close-shift dialog`
- `40464d2 Merge pull request #11 from NotAbdelrahmanelsayed/fix/search-autoadd-instock`
- `294f052 fix(pos): exact barcode match anywhere in results wins`
- `610316d fix(pos): Enter on a name search adds the first in-stock match`
- `1476512 Merge pull request #10 from NotAbdelrahmanelsayed/fix/arabic-invoice-no`
- `3e13b17 fix(pos): receipt shows the invoice number only`
- `97483f1 feat(pos): show short Arabic invoice number instead of the series name`
- `fe1f236 Merge pull request #9 from NotAbdelrahmanelsayed/feat/phone-cash-default-1210`
- `07d6a90 feat(pos): cash is the default pay method, default customer on every cart, in-stock items first on phones`
- `57ba3bc Merge pull request #8 from NotAbdelrahmanelsayed/feat/mobile-pos-polish`
- `73b3cff fix(pos): phone item grid badge, pager and search row`
- `e9f02ae Merge pull request #7 from NotAbdelrahmanelsayed/feat/mobile-quick-cash-sale`
- `33febf7 feat(pos): one-tap cash sale bar on phones`
- `9c00955 Merge pull request #6 from NotAbdelrahmanelsayed/fix/save-price-from-item-dialog`
- `127d8b1 fix(pos): save price changes from the item dialog right away`
- `27558d9 feat(pos): buying price and last price change in POS product forms`
- `d88555a Merge feat/copy-invoice-image: copy image in customer account dialog`
- `65ca8ab feat(pos): copy invoice as image from the customer account dialog`
- `d138060 Merge feat/copy-invoice-image: copy invoice as image`
- `825f0ac feat(pos): copy invoice as image from invoice history`
- `dd980bd perf(pos): reduce checkout submission work`
- `8d99694 Merge sync/upstream-pos-product-management: pull upstream PR #314 (in-POS product/item editing)`
- `49fb128 Merge remote-tracking branch 'upstream/develop' into sync/upstream-pos-product-management`
- `1ad81a7 fix: filter expired/future-dated Item Price rows in POS item price lookups`
- `faeef17 Merge feature/pos-cash-loan: cash loans delegate to easy_entry, AR surfaces wired`

## All 341 upstream-only commits

| Commit | Classification | Subject |
|---|---|---|
| `2ae8f01` | bug fix, risky: schema/patch/API/accounting | Merge pull request #456 from BrainWise-DEV/fix/cashier-permissions |
| `78a00f5` | bug fix, risky: schema/patch/API/accounting | fix(permissions): give the POSNext Cashier role what the POS reads |
| `d05445f` | perf/deadlock, bug fix, risky: schema/patch/API/accounting | Merge pull request #453 from BrainWise-DEV/fix/checkout-reliability |
| `66a2e19` | maintenance/docs/merge | chore: release v3.0.0 |
| `019b0c9` | maintenance/docs/merge | Merge pull request #454 from BrainWise-DEV/ci/node-lts |
| `1d4c6aa` | maintenance/docs/merge | ci: build with the Node LTS and use actions that run on Node 24 |
| `eedf4d4` | bug fix, feature | fix(translations): add Arabic rows for the new checkout messages |
| `64ed3a1` | maintenance/docs/merge | docs: expand Claude Code Rules with detailed guidelines on stack, commands, skills, and best practices |
| `322b3a0` | feature | docs: add Refactoring.md (status, pending work, manual test guide) |
| `0c0ad74` | perf/deadlock, risky: schema/patch/API/accounting | refactor(checkout): make the POS checkout reliable and lean on ERPNext |
| `4bcb416` | maintenance/docs/merge | Merge pull request #452 from BrainWise-DEV/chore/remove-test-only-tooling |
| `b1c27bb` | perf/deadlock, bug fix | chore: move test fixtures out of the removed tooling; drop the perf tooling hook |
| `8cf9994` | maintenance/docs/merge | chore: remove test-site-only tooling from the app |
| `d4a4b6f` | bug fix | Merge pull request #451 from BrainWise-DEV/fix/ci-python-3.11 |
| `f39648c` | maintenance/docs/merge | ci: run on Python 3.11 (Frappe version-15 now requires it) |
| `7008957` | bug fix | Merge pull request #450 from BrainWise-DEV/fix/edit-dialog-promotion-warehouse |
| `7fae3d3` | bug fix | fix(editItem): send the line's warehouse when checking for an active promotion |
| `7933168` | perf/deadlock, feature, risky: schema/patch/API/accounting | Merge pull request #449 from BrainWise-DEV/feat/invoice-submit-performance |
| `1b307d1` | perf/deadlock | docs+tools: lock/deadlock investigation tooling and findings |
| `63797dd` | bug fix | fix(posCart): classify checkout failures; reuse the draft when the same cart is retried |
| `598b8c3` | bug fix, risky: schema/patch/API/accounting | fix(pos): never swallow database lock errors on the checkout path |
| `f5aa6b8` | perf/deadlock, bug fix, feature, risky: schema/patch/API/accounting | feat(diagnostics): locate checkout deadlocks; fix silent loggers; verify retry safety |
| `c8983f6` | perf/deadlock | docs: withdraw the READ COMMITTED recommendation; record the client's deadlock location |
| `2116b2a` | perf/deadlock, bug fix | fix(posCart): retry checkout calls that lose a database deadlock |
| `a65c5f1` | perf/deadlock, bug fix, risky: schema/patch/API/accounting | fix(pos): overlapping or repeated submits of the same sale no longer fail with a deadlock or "Offline Invoice Sync not found" |
| `e4bf8f3` | perf/deadlock, feature, risky: schema/patch/API/accounting | Merge pull request #448 from BrainWise-DEV/feat/invoice-submit-performance |
| `2acd8de` | maintenance/docs/merge | style: apply prettier to draftManager spec |
| `da961fc` | risky: schema/patch/API/accounting | Refactor code for improved readability and consistency |
| `9382188` | perf/deadlock | docs: invoice submit performance status and next steps |
| `ab59326` | perf/deadlock, bug fix | fix(posCart): safe double-click and timeout handling for invoice submit |
| `9b56d84` | perf/deadlock, risky: schema/patch/API/accounting | perf(pos): speed up and harden invoice submit for large carts |
| `1858667` | bug fix | Merge pull request #445 from BrainWise-DEV/fix/fnf-discount-reset-after-offer |
| `ef6395d` | bug fix | fix(pos): a loaded draft is re-priced by a forced offer pass |
| `27dc3b5` | bug fix | fix(posCart): reset stale offer state and restore F&F after promotion ends |
| `4e958c6` | bug fix | Merge pull request #442 from BrainWise-DEV/fix_pos_cart_reset_discounts |
| `d3a0e33` | bug fix | fix(posCart): clear pricing rules and reset discounts for items without valid promotions |
| `97609c9` | bug fix, risky: schema/patch/API/accounting | Merge pull request #433 from NotAbdelrahmanelsayed/fix/ci-pin-ubuntu-24.04 |
| `59b715d` | bug fix | fix(customers): improve error handling in customer creation and update |
| `fc8e3b1` | feature, risky: schema/patch/API/accounting | Merge pull request #439 from BrainWise-DEV/feature/PN-130-ff-integration |
| `5812b25` | feature, risky: schema/patch/API/accounting | Merge branch 'develop' into feature/PN-130-ff-integration |
| `e7ddb79` | bug fix, risky: schema/patch/API/accounting | Merge pull request #438 from BrainWise-DEV/fix/PN-edit-customer-prefill |
| `3223a15` | bug fix, risky: schema/patch/API/accounting | fix(customers): persist email and phone when editing a customer |
| `3438e48` | bug fix | fix(customers): prefill first and last name when editing a customer |
| `704cbfb` | bug fix, risky: schema/patch/API/accounting | Merge pull request #437 from BrainWise-DEV/fix/PN-duplicate-email-dialog-tests |
| `86c5cba` | risky: schema/patch/API/accounting | test(customers): assert cashier sees Magento's duplicate message |
| `c5c23aa` | feature, risky: schema/patch/API/accounting | Merge pull request #436 from BrainWise-DEV/feature/PN-ff-email-api-error |
| `147db8f` | bug fix, risky: schema/patch/API/accounting | Merge pull request #435 from BrainWise-DEV/fix/PN-existing-customer-select |
| `86c37c8` | feature, risky: schema/patch/API/accounting | feat(customers): let the cashier select an existing customer on email/phone conflict |
| `82f5e59` | bug fix, risky: schema/patch/API/accounting | fix(pos): put the session CSRF token in /pos boot; let integrations reject a customer create |
| `32c6dc1` | bug fix, risky: schema/patch/API/accounting | fix(customers): show Magento's own error for email conflicts; F&F scheme note |
| `e002f73` | bug fix | fix(ci): pin Server job to ubuntu-24.04 |
| `66dfba8` | bug fix, risky: schema/patch/API/accounting | fix(customers): make email OTP wording and payload explicitly email-only |
| `72f0d68` | bug fix, risky: schema/patch/API/accounting | fix(customers): email OTP works for new POS customers without a Magento id |
| `f7c55a3` | bug fix | Merge pull request #431 from BrainWise-DEV/fix/offers-stock-bundled-flicker |
| `b9b6d69` | bug fix | fix(pos): keep fixed-amount line discount fixed on qty change |
| `021255e` | feature, risky: schema/patch/API/accounting | Merge pull request #427 from BrainWise-DEV/feat/cart-offers-and-payment-ux |
| `686abc1` | risky: schema/patch/API/accounting | Merge remote-tracking branch 'origin/develop' into tmp/pr427-push |
| `c45a6fc` | bug fix, risky: schema/patch/API/accounting | Merge pull request #429 from BrainWise-DEV/fix/same-sku-b2g1-min-qty |
| `217d6ab` | feature, risky: schema/patch/API/accounting | Merge pull request #425 from BrainWise-DEV/feat/pos-visual-refresh-and-layout |
| `7764905` | feature, risky: schema/patch/API/accounting | Merge pull request #426 from BrainWise-DEV/feat/scanner-keyboard-and-item-pickers |
| `e2b2e05` | feature, risky: schema/patch/API/accounting | Merge pull request #424 from BrainWise-DEV/feat/arabic-translations-and-locale-formats |
| `5c468d1` | bug fix | Merge pull request #428 from BrainWise-DEV/fix/pos-login-requires-https |
| `c6a759a` | bug fix | fix(pos): same-SKU GWP gift added on top of paid qty (no carve); typed qty mirrors display |
| `8765cfa` | bug fix | fix(pos): same-SKU GWP gift added on top of paid qty (no carve); typed qty mirrors display |
| `cf7ac13` | maintenance/docs/merge | test(pos): replay same-SKU GWP against paid-only server (scan 2/3, reduce 3->2->1) |
| `6ead3b3` | maintenance/docs/merge | test(pos): replay same-SKU GWP against paid-only server (scan 2/3, reduce 3->2->1) |
| `7f255e2` | bug fix | fix(pos): count carved same-SKU free units in offer eligibility so reducing qty keeps GWP consistent |
| `8045d32` | bug fix | fix(pos): resolve same-SKU free item min_qty robustly (comma/array pricing_rules, applied-offer fallback) |
| `75cd234` | bug fix | fix(pos): count carved same-SKU free units in offer eligibility so reducing qty keeps GWP consistent |
| `c4775c8` | bug fix | fix(pos): resolve same-SKU free item min_qty robustly (comma/array pricing_rules, applied-offer fallback) |
| `1d42d90` | feature, risky: schema/patch/API/accounting | Merge remote-tracking branch 'origin/develop' into feature/PN-130-ff-integration |
| `5afb147` | bug fix | fix(i18n): Arabic for an order discount refusing or removing a whole-cart coupon |
| `5ea33ef` | bug fix | fix(pos): an order discount and a whole-cart coupon never overwrite each other |
| `bc9e9e4` | bug fix | fix(pos): require HTTPS to sign in, except in dev mode |
| `9207fa1` | bug fix | fix(i18n): Arabic for the secure-connection login notice |
| `bf967c6` | bug fix | fix(pos): saving row reads cleanly in both directions |
| `2d98555` | bug fix | fix(pos): keep the search placeholder clear of the F4 hint and scanner icons |
| `4e90365` | bug fix | fix(pos): held invoice cards show the total the customer pays |
| `1f3322e` | bug fix | fix(i18n): Arabic for a coupon stacked on a promotion |
| `56cf150` | bug fix | fix(pos): a coupon stacked on a promotion shows its own share |
| `2d590e9` | bug fix | fix(i18n): Arabic for the coupon vs. existing discount setting |
| `c1fa00f` | feature | feat(pos): say which lines kept their promotion when a coupon is applied |
| `380813d` | feature | feat(pos): choose what a coupon does on lines that already have a discount |
| `ca5b576` | bug fix | fix(pos): offer card benefit wraps instead of running under the type badge |
| `995c9a2` | bug fix | fix(pos): show the gift's picture even when the offer engine sends none |
| `d16ad12` | bug fix | fix(i18n): Arabic for the free gift line's amount label |
| `7172ee8` | feature | feat(pos): a free gift reads as its own line, with picture and value |
| `747ce23` | bug fix | fix(pos): order the cart price row as boxes so RTL reads 3 × price |
| `a53533d` | bug fix | fix(pos): isolate quantity and amounts in the cart price row for RTL |
| `cd33f03` | bug fix | fix(i18n): drop rows for the removed offer coach strings |
| `cbbf111` | maintenance/docs/merge | refactor(pos): drop the in-cart offer strip; offers live in the offers popup |
| `18f4024` | bug fix | fix(i18n): refetch cached translations on every new build |
| `05a95bd` | feature | feat(pos): wide two-column variant picker instead of a tall narrow one |
| `65f9377` | feature | feat(pos): offer coach and a cart line that says what the customer saves |
| `f732b26` | bug fix | fix(i18n): Arabic for the cart savings line and the offer coach |
| `2a31871` | bug fix | fix(pos): let the sale area fill the screen down to the footer |
| `7617ac0` | bug fix | fix(pos): drop a whole-cart coupon when the cart empties |
| `5ff9295` | bug fix | fix(pos): ignore Enter for 500ms after the payment dialog opens |
| `ea243e5` | bug fix | fix(pos): carry the chosen batch's expiry onto the cart line |
| `eee22aa` | bug fix, risky: schema/patch/API/accounting | fix(pos): keep the Powered by footer on the sale screen as a slim 24px strip |
| `394398c` | bug fix | fix(i18n): Arabic for the barcode-miss and amount-off offer strings |
| `5857c0e` | feature | feat(pos): pass batch expiry, actionable not-found copy, drop routine add toasts |
| `5417a0a` | bug fix, feature | fix(i18n): add Arabic rows for the item grid and promotion status strings |
| `6641c40` | bug fix, feature | fix(i18n): add Arabic rows for the cart, offers, held-invoice and returns strings |
| `eae52ad` | bug fix | fix(pos): keep the pager range in reading order, guard Esc behind open selects |
| `488e0a5` | bug fix | fix(pos): near-miss offers in the offers dialog; exact cash yields to write-off |
| `fef7f1a` | feature | feat(pos): dense unpaid-invoice table and chip counts that partition the tab |
| `38b9232` | maintenance/docs/merge | refactor(i18n): use the locale-aware date/time helpers in unowned call sites |
| `13bb67b` | bug fix | fix(pos): returns dialog points to search instead of "no invoices found" |
| `abaf52e` | bug fix | fix(pos): use the Hold and Draft Invoices keys that carry the Arabic names |
| `286d3a7` | feature | feat(pos): exact cash is the payment dialog's primary action, credit asks twice |
| `6de29cf` | feature | feat(pos): promotion management closes on Esc, is a labelled dialog, uses the action primary |
| `6160432` | feature | feat(pos): tighten the POS header into one 52px bar with 40px controls |
| `9423c7e` | bug fix, feature | fix(i18n): align new Arabic rows with the file's register; add scanner and month strings |
| `9ba1a28` | bug fix | fix(i18n): keep old translation bundles as a stale offline fallback |
| `1203a0f` | feature | feat(pos): held invoices titled customer · time · total, open one can't reload |
| `5401fa9` | feature | feat(pos): search box clear button, F4 hint and highlight hooks for keyboard search |
| `0fdf7f6` | bug fix, risky: schema/patch/API/accounting | fix(pos): coupon dialog titled Coupon, labelled Apply, errors shown once |
| `25c94d3` | bug fix | fix(pos): keep the item/cart split as a ratio, cap the cart at 520px, drop the sale-screen footer |
| `74c0aee` | feature | feat(pos): scan-first cart line with nested gifts, savings and coupon chip |
| `7a1c0d0` | feature | feat(pos): offers lead with what the customer gets, with progress to unlock |
| `8b5bb8b` | feature | feat(pos): legible, keyboard-reachable item grid with container-driven columns |
| `78d189f` | feature | feat(pos): keyboard-complete pickers with FEFO batches, serial scan and variant stock |
| `982edb1` | bug fix | fix(pos): F4/F8/F9 work from the search box; skip the unit picker with one unit |
| `e30b170` | feature | feat(pos): add the visible result on a name-search Enter, arrow-key results, Esc to clear |
| `4b7e0ab` | feature | feat(i18n): format dates, times and currency in the user's locale |
| `fd1b976` | maintenance/docs/merge | test(i18n): fail CI when a POS __() key has no Arabic row |
| `70d98da` | bug fix | fix(i18n): complete the Arabic POS dictionary |
| `6dc6d1b` | bug fix | fix(pos): keep a whole-cart coupon through offer changes, say why it is dropped |
| `542d69c` | bug fix | fix(pos): one toast at a time, latest wins, bottom-start corner |
| `a2e18cc` | feature | feat(pos): per-item low-stock threshold and 4.5:1 stock badge colours |
| `5a734de` | feature | feat(pos): bundle IBM Plex Sans Arabic/Latin, add colour tokens and button variant map |
| `d9709f0` | bug fix | fix(pos): typed quantity is the line's total units on same-item gift lines |
| `6d3f507` | bug fix, risky: schema/patch/API/accounting | fix(i18n): let pos_next's own translations win in the POS dictionary |
| `47d2c9a` | bug fix | Merge pull request #423 from BrainWise-DEV/fix/skip-expense-cache-when-disabled |
| `368b8ef` | bug fix | fix(pos): skip expense cache preload when POS expense is disabled |
| `eb992eb` | feature, risky: schema/patch/API/accounting | Merge pull request #389 from BrainWise-DEV/feat/expense-void-auth-shift-history-ui |
| `51408d6` | bug fix, risky: schema/patch/API/accounting | Merge pull request #422 from BrainWise-DEV/fix/free-gift-image |
| `5bdcfa9` | bug fix | Merge pull request #421 from BrainWise-DEV/fix/coupon-max-discount-cap |
| `be91181` | bug fix, risky: schema/patch/API/accounting | fix(pos): show the image of free gift items in the cart |
| `d4ce30c` | bug fix | fix(pos): honour coupon max discount cap on header coupons |
| `a1fd0e0` | bug fix | Merge pull request #420 from BrainWise-DEV/fix/gwp-same-item-min-qty |
| `f179faa` | bug fix | fix(pos): keep same-item free gift when cart holds exactly min_qty |
| `8b3a151` | feature, risky: schema/patch/API/accounting | feat(ff): allow email OTP verification for F&F members when the POS switch is off |
| `f3dd10b` | feature | feat(ff): show Approved Domains email block in POS and re-check after OTP |
| `26a16a6` | maintenance/docs/merge | refactor(ff): drop legacy Settings.user_message in favour of Friends and Family Message |
| `e2e63ee` | feature, risky: schema/patch/API/accounting | Merge origin/feat/receipt-sales-person into feature/PN-130-ff-integration (keep dev-miraaya receipt changes) |
| `2cff33d` | feature, risky: schema/patch/API/accounting | Merge origin/develop into feature/PN-130-ff-integration |
| `bd5cde3` | bug fix | fix(pos): keep email verified state after OTP verify and reopen |
| `7204fc1` | feature | feat(pos): EmailVerificationPanel in customer dialog (OTP verify via Magento) |
| `2e425de` | feature, risky: schema/patch/API/accounting | feat(customers): Magento email OTP verification API, fields and settings flag |
| `e4a8d4c` | bug fix, risky: schema/patch/API/accounting | fix(imports): correct module name from rename_location_doctypes to rename_locations_doctypes |
| `095d8a8` | maintenance/docs/merge | Merge pull request #418 from BrainWise-DEV/chore/bump-vite-vitest-security |
| `433d3b1` | maintenance/docs/merge | chore(deps): bump vite, vitest, vite-plugin-static-copy to clear Dependabot alerts |
| `f8f7f25` | feature, risky: schema/patch/API/accounting | Merge pull request #417 from BrainWise-DEV/feature/ff-allow-profile-ui |
| `5c1a5aa` | feature, risky: schema/patch/API/accounting | feat(F&F): honor POS Profile 'Allow F&F' in the POS |
| `85d9465` | bug fix, risky: schema/patch/API/accounting | fix(expenses): harden Void POS Expense gate (server-derived profile/amount, release grant on failed cancel) |
| `a0879d0` | feature, risky: schema/patch/API/accounting | feat(receipt): hide multiple sales persons on receipt unless 'Print Multiple Sales Persons' (POS Settings, default off) is enabled |
| `935d8ef` | feature, risky: schema/patch/API/accounting | feat(receipt): translate Customer label on Jinja receipt (customer name already printed) |
| `617212c` | feature, risky: schema/patch/API/accounting | feat(receipt): translate Sales Person label on printed receipt (Jinja + client-side) |
| `6d1372a` | bug fix | Merge pull request #416 from BrainWise-DEV/fix/offers-loop-clean |
| `649b862` | bug fix | fix(offers): stop apply/remove loop for min_amt offers; drop stale promo discounts; consistent Applied badge |
| `17d1cdb` | bug fix | fix(cart): show 0 for fully discounted/free lines and strike list price |
| `f011eae` | risky: schema/patch/API/accounting | Merge origin/develop into F&F POS integration (PN-130) |
| `005a3d0` | feature, risky: schema/patch/API/accounting | Merge pull request #361 from NotAbdelrahmanelsayed/feat/partial-payments-shift-reconciliation |
| `f9be72f` | feature, risky: schema/patch/API/accounting | feat(pos): rename location doctypes to avoid conflicts with third-party apps |
| `87f2897` | bug fix | Merge pull request #415 from BrainWise-DEV/fix/coupon-stack-on-discounted-lines |
| `2046e21` | bug fix | fix(pos): stack line-level coupons on already discounted lines |
| `f39c90d` | maintenance/docs/merge | Merge pull request #409 from BrainWise-DEV/PN-121-POS-Coupon-limit-coupons-to-specific-Items-Item-Groups-or-Brands |
| `9bd05c4` | risky: schema/patch/API/accounting | Merge develop into PN-121; keep develop's optional-app flags hook |
| `6a5469f` | risky: schema/patch/API/accounting | Merge pull request #359 from BrainWise-DEV/PN-83-Batch-Serial-unable-to-select-at-offline-mode |
| `0963eba` | bug fix, risky: schema/patch/API/accounting | Merge pull request #412 from BrainWise-DEV/fix/pos-app-flags-boot |
| `f314d63` | bug fix, risky: schema/patch/API/accounting | fix(pos): detect optional apps on /pos via window.posnext_app_flags |
| `f6ff25a` | bug fix | fix(PN-130): keep an applied coupon when apply_offers reports no header discount |
| `3f39796` | bug fix, risky: schema/patch/API/accounting | fix(PN-130): detect posnext_promotions on /pos so F&F endpoints are called |
| `2574127` | feature | feat(PN-130): F&F badge, price breakdown and cashier messages in POS |
| `5e1ee35` | maintenance/docs/merge | Merge pull request #410 from BrainWise-DEV/chore/ci-apt-update-mariadb |
| `4fd0156` | bug fix | fix(ci): refresh apt before installing mariadb-client |
| `d28f77a` | risky: schema/patch/API/accounting | Merge branch 'develop' into PN-121-POS-Coupon-limit-coupons-to-specific-Items-Item-Groups-or-Brands |
| `0525f32` | risky: schema/patch/API/accounting | Merge pull request #407 from BrainWise-DEV/staging-extras-into-develop-v2 |
| `23ab0f9` | maintenance/docs/merge | refactor(pyproject): remove unused developer and frappe dependencies |
| `575fe9b` | feature, risky: schema/patch/API/accounting | feat(coupons): limit POS coupons to specific items, item groups or brands (PN-121) |
| `33fceb8` | bug fix, risky: schema/patch/API/accounting | style: format the lines added in the review fixes |
| `9b1679c` | risky: schema/patch/API/accounting | test(sales-person): cover sales-team resolution, returns and customer helpers; run in CI |
| `093ab64` | bug fix, risky: schema/patch/API/accounting | fix(sales-person): update Sales Team rows in place and keep ERPNext checks |
| `de205cf` | perf/deadlock, bug fix, risky: schema/patch/API/accounting | fix(invoices): fall back to the draft's saved cashier team on submit |
| `e56bdbd` | perf/deadlock, risky: schema/patch/API/accounting | perf(sales-person): slim get_sales_persons and cache the item picker list |
| `85afc5c` | bug fix, risky: schema/patch/API/accounting | fix(sales-person): enforce commission rate checks via Sales Person validate hook |
| `951a7e4` | bug fix, risky: schema/patch/API/accounting | fix(invoices): run customer checks after develop's customer auto-create |
| `c1623c7` | bug fix, risky: schema/patch/API/accounting | fix(sales-person): stop blocking returns of invoices without a sales person |
| `f55b068` | bug fix, risky: schema/patch/API/accounting | fix(sales-person): never reject offline-synced sales over sales persons |
| `77a9797` | risky: schema/patch/API/accounting | style: apply ruff format and import sorting to code added by this branch |
| `51062de` | maintenance/docs/merge | chore: restore blank separator line in .gitignore |
| `fb2aad7` | bug fix, risky: schema/patch/API/accounting | fix(invoices): keep item-row customer in sync with the invoice customer |
| `c80f6bd` | maintenance/docs/merge | build(pos): declare reka-ui as a direct dependency |
| `4987990` | feature | feat(pos): fall back to the POS Profile default customer on the client |
| `d820b59` | bug fix | chore: sync small staging fixes (empty default phone country, ignore CLAUDE.md) |
| `fe172e7` | bug fix, risky: schema/patch/API/accounting | fix(patches): create the expense cancel field before backfilling it |
| `fb42eba` | feature, risky: schema/patch/API/accounting | feat: add accounting dimensions for POS items in Sales Invoices, ensuring customer data is applied to each item row |
| `6b2a5ab` | feature, risky: schema/patch/API/accounting | feat(invoices): require a customer for receivable payments in the POS API |
| `f16c847` | feature | feat(payment): enhance PaymentDialog to validate sales person selection for credit account payments |
| `5895580` | feature, risky: schema/patch/API/accounting | feat(commission): enhance commission calculation logic to prioritize post-discount amounts |
| `0ca15ca` | feature, risky: schema/patch/API/accounting | feat(sales): add item-level sales person selection and display in invoice and return dialogs |
| `528694a` | bug fix, feature | fix: add frappe-dependencies to pyproject.toml for Frappe Cloud |
| `588c34c` | feature, risky: schema/patch/API/accounting | feat: enhance Inventory Impact and Fast Movers Report with warehouse filter and grouping by POS Profile |
| `3fb11c3` | feature | feat(pos): open the POS while already offline |
| `67f67a3` | bug fix | fix(PN-83): deduct the offline batch cache after an online sale too |
| `b641200` | bug fix | fix(PN-83): reload all customers when the customer cache is empty |
| `f7f8bf5` | bug fix | fix(PN-83): accurate cache indicator on boot; sync queued invoices at startup |
| `171f597` | bug fix | fix(PN-83): stop item re-caching and stock sync from wiping batch/serial data |
| `fb85f7f` | bug fix, risky: schema/patch/API/accounting | fix(shift-closing): validate shift before recording due payments |
| `cbefd70` | feature, risky: schema/patch/API/accounting | Merge remote-tracking branch 'upstream/develop' into feat/partial-payments-shift-reconciliation |
| `7631d69` | bug fix | fix(PN-83): refresh stock, batch and serial data after offline sync |
| `ee98c68` | bug fix | fix(PN-83): deduct stock and batch qty locally on an offline sale |
| `fe550de` | bug fix | fix(PN-83): restore the POS Profile default customer offline |
| `50f5602` | bug fix | fix(PN-83): consume and return serials in the durable cache when offline |
| `173207e` | bug fix | fix(PN-83): keep serials held while a draft parks them |
| `0c69819` | maintenance/docs/merge | chore(PN-83): address re-review non-blocking notes |
| `f21dd70` | maintenance/docs/merge | style(N-1): biome format offline items test |
| `843bd52` | feature | feat(shift-history): rebuild dialog on the POSNext modal with an RTL-safe table |
| `4fd9cd0` | bug fix | fix(expenses): tidy dialog layout and make void a solid red action |
| `1b40a00` | feature, risky: schema/patch/API/accounting | feat(expenses): redesign expense dialog and gate void behind authorization |
| `82468c1` | bug fix, risky: schema/patch/API/accounting | Merge pull request #388 from BrainWise-DEV/fix/linked-return-credit-source |
| `f2b5594` | bug fix | fix: register the POS Next Auth Gate module |
| `5b311ca` | bug fix | fix(pos): arm the session lock after opening a shift |
| `bb6b97c` | bug fix, risky: schema/patch/API/accounting | fix(credit): show credit errors in the company currency |
| `4746773` | bug fix, risky: schema/patch/API/accounting | fix(credit): report zero customer credit as 0.0, not -0.0 |
| `899105d` | risky: schema/patch/API/accounting | docs(credit): describe which invoices hold customer credit |
| `d737fc3` | bug fix, risky: schema/patch/API/accounting | fix(credit): roll back the sale when credit redemption fails |
| `667dcd5` | bug fix, risky: schema/patch/API/accounting | fix(credit): offer linked POS return credit from the invoice that carries it in the GL |
| `b100f7a` | risky: schema/patch/API/accounting | test(credit): give linked returns the original's posting time |
| `826f282` | risky: schema/patch/API/accounting | test(credit): reproduce linked POS return credit booked on the wrong invoice |
| `6e8f2e9` | bug fix, risky: schema/patch/API/accounting | Merge pull request #380 from BrainWise-DEV/fix/pos-fills-available-viewport |
| `46afd7f` | risky: schema/patch/API/accounting | Merge pull request #381 from BrainWise-DEV/PN-118-adding-sales-person-to-sales-invoice |
| `4bff5e1` | feature, risky: schema/patch/API/accounting | Merge pull request #366 from NotAbdelrahmanelsayed/feat/keyboard-shortcuts-f4-f8-f9 |
| `6ae0918` | feature, risky: schema/patch/API/accounting | feat(invoice): add sales person and coupon details to invoice display and print format |
| `cd208fd` | maintenance/docs/merge | Merge pull request #378 from BrainWise-DEV/PN-110-Create-a-Frappe-bench-CLI-command-that-installs-dependency-apps-for-pos_next-on-a-given-site |
| `22cce47` | bug fix | fix(pos): the till hung off the bottom of the screen under host chrome |
| `f6db60e` | bug fix | fix: keyboard shortcuts bypass session lock and clear-cache overlays |
| `5ed051a` | bug fix, risky: schema/patch/API/accounting | Merge pull request #379 from BrainWise-DEV/fix/demo-banner-hashed-asset |
| `3dab66e` | bug fix | fix(pos): load the demo banner by its hashed URL, not a fixed path |
| `8f6e8b8` | maintenance/docs/merge | docs: update README with bootstrap dependencies instructions and clarify app behaviors |
| `84916b7` | risky: schema/patch/API/accounting | Merge pull request #377 from BrainWise-DEV/PN-111-item-code-settings-not-reflected-in-pos-screen |
| `c6c034e` | feature, risky: schema/patch/API/accounting | feat(settings): enable display of item codes in POS UI |
| `ef9fccc` | maintenance/docs/merge | Merge pull request #376 from BrainWise-DEV/PN-103-cheek-this-drop-down-list |
| `2c9aa96` | bug fix | fix(promotions): show coupon filter dropdowns above the overlay |
| `0d71f96` | feature, risky: schema/patch/API/accounting | Merge pull request #360 from BrainWise-DEV/feature/thin-develop-split |
| `9f9ba2c` | bug fix, feature, risky: schema/patch/API/accounting | feat(wallet): ensure deterministic wallet creation by ordering POS profiles by creation date feat(posCart): normalize pricing rules to prevent corruption from server responses feat(authorization): prevent multiple gated requests from overwriting state |
| `c58e71b` | feature, risky: schema/patch/API/accounting | Merge remote-tracking branch 'origin/feature/thin-develop-split' into feature/thin-develop-split |
| `54d6687` | feature, risky: schema/patch/API/accounting | feat(pos): introduce merge_pos_settings function for consistent POS settings |
| `4a0ea1c` | feature | feat(sale): enhance UOM handling for free promotional items |
| `8a7db39` | feature | feat(sale): enhance mobile number handling in CreateCustomerDialog |
| `e96338f` | feature, risky: schema/patch/API/accounting | feat(sale): implement locking mechanism for free promotional items |
| `b9dba10` | bug fix, risky: schema/patch/API/accounting | fix(authorization): restrict setting another user's PIN to System Manager only |
| `703e152` | feature, risky: schema/patch/API/accounting | Merge branch 'develop' into feature/thin-develop-split |
| `fe7a460` | risky: schema/patch/API/accounting | Merge pull request #318 from BrainWise-DEV/PN-65-Excepenses-In-Pos-Screen |
| `4469418` | bug fix, risky: schema/patch/API/accounting | fix(closing-shift, report): replace Employee with Cashier |
| `1879131` | risky: schema/patch/API/accounting | All five blockers are in. Summary: |
| `3fa6110` | bug fix, risky: schema/patch/API/accounting | Fixed #1 and #2. All 60 expense tests pass. |
| `6053747` | risky: schema/patch/API/accounting | Enhance ExpenseDialog and API for improved expense management |
| `5c1e83a` | bug fix | Fixed. netCashImpact now uses ?? instead of //, same as grossSales, so a real sales_total of 0 is kept and returns aren’t subtracted twice. |
| `1dbb006` | maintenance/docs/merge | refactor(ExpenseDialog): enhance UI and improve translations |
| `435904a` | maintenance/docs/merge | Replaced all three browser window.confirm dialogs in ExpenseDialog.vue with an in-app confirmation dialog (same pattern as PaymentDialog). |
| `0d32e69` | feature, risky: schema/patch/API/accounting | feat(expenses): implement offline expense handling and sync functionality |
| `438f9dd` | maintenance/docs/merge | style(T9): wrap BatchSerialDialog offline items import |
| `93d5887` | feature | test(T8): add vitest config and offline serial cache unit tests |
| `3d87924` | bug fix | fix(T7): skip phantom item rows; require warehouse on serial return |
| `bd6f34d` | bug fix | fix(T6): drop pagination batch/serial fan-out; TTL-dedupe search |
| `ddf82e2` | bug fix | fix(T5): drop offline serial fallback that skips isCacheValid |
| `b2adb1c` | bug fix | fix(T4): make offline cache mutators atomic with Dexie transactions |
| `65fba4f` | perf/deadlock, bug fix | fix(T3): skip serial return on post-submit clearCart |
| `59e6f51` | bug fix | fix(T2): remove consumeCachedBatchQty with no return path |
| `4b5eb31` | bug fix | fix(T1): stop double-subtracting offline batch qty |
| `3ba3e24` | risky: schema/patch/API/accounting | style: restore blank line after imports in test_pos_closing_shift |
| `e80cbc7` | bug fix, risky: schema/patch/API/accounting | chore(expenses): drop dead bootstrap company_currency and fix dialog comment |
| `dbaa7c8` | bug fix | Fixed. companyCurrency now reads shiftState.value.company?.default_currency — the Company document already present from check_opening_shift, create_opening_shift, and offline restore — instead of the nonexistent company_currency on the POS Profile. |
| `6126b50` | maintenance/docs/merge | onUnmounted now clears accountSearchTimer, so a close within the 250 ms debounce won’t fire a leftover search. |
| `0c62dc8` | risky: schema/patch/API/accounting | T1 and T4 no longer depend on leftover promotions data. |
| `c6e4e3d` | risky: schema/patch/API/accounting | Closed: typed expense amounts, the shift limit, and JE booking now share company currency. |
| `7ae55ac` | bug fix, risky: schema/patch/API/accounting | Fixed. _resolve_payment_account now only looks up Mode of Payment Account and then throws the informative error. |
| `331c060` | risky: schema/patch/API/accounting | Refactor SQL query in get_expense_accounts to use f-string for limit parameter. This change enhances readability and maintains functionality while ensuring proper handling of the limit value. |
| `64e46f3` | maintenance/docs/merge | L1 closed. ExpenseDialog in POSSale.vue now listens to both emits. |
| `629c8b9` | risky: schema/patch/API/accounting | T4 closed. Three integration tests in test_pos_closing_shift.py now cover the expense → reconciliation seam. |
| `1869560` | risky: schema/patch/API/accounting | T1 closed. One real JE integration test now exercises the money path. |
| `603f5b0` | maintenance/docs/merge | Dropped the "USD" default. currency is now optional and resolves as props.currency // shiftStore.profileCurrency, so a forgotten prop still gets the open profile’s currency instead of a wrong hardcode. |
| `9431f26` | bug fix, risky: schema/patch/API/accounting | Fixed. The closing-shift expense child table is now a proper audit trail. |
| `258fdc6` | risky: schema/patch/API/accounting | Permission bypass — Dropped the cancel-path assertion on flags.ignore_permissions, and stopped mentioning the bypass in the employee-list test docstring. The production code can keep the till trade-off; tests no longer lock it in. |
| `78aa29d` | risky: schema/patch/API/accounting | reafactor(POS Expense Report) 1. Company scoping — Company is required (UI reqd: 1 + server throw), defaults to the user’s Company default, and is checked against get_permitted_documents("Company") before the SQL runs. |
| `362714b` | risky: schema/patch/API/accounting | 1. Shift total from custom field — solved get_shift_expense_total (and get_pos_expenses / the expense report) now sum Journal Entry Account credit rows in company currency, not posa_expense_amount. |
| `ce5a868` | perf/deadlock, bug fix, risky: schema/patch/API/accounting | Fixed. validate_expense_amount now takes a SELECT … FOR UPDATE on the opening shift before reading the expense SUM: A second concurrent request blocks on that lock until the first finishes (JE insert/submit + request commit), then re-reads the updated total and enforces the limit correctly. Dialog reads are unchanged — they never call this path. All 19 expense unit tests pass, including one that asserts the lock precedes the SUM. |
| `d235ec7` | risky: schema/patch/API/accounting | Changes |
| `76b721c` | feature, risky: schema/patch/API/accounting | Add POS Expense Report to POSNEXT Workspace |
| `11e8173` | feature, risky: schema/patch/API/accounting | feat(expenses): enhance shift expense management and validation |
| `0d84eb0` | feature, risky: schema/patch/API/accounting | feat(pos): implement POS expense recording and summary features |
| `582ef7b` | bug fix, risky: schema/patch/API/accounting | Merge pull request #373 from BrainWise-DEV/fix/pos-profile-cint-import |
| `472dcf1` | bug fix, risky: schema/patch/API/accounting | fix(pos_profile): import cint for allow_credit_sale resolution |
| `e55cf49` | feature, risky: schema/patch/API/accounting | Merge branch 'develop' into feature/thin-develop-split |
| `479d06a` | bug fix, risky: schema/patch/API/accounting | Authorization gate: Now only applies to POS documents and skips internal framework operations, preventing unrelated back-office documents from being blocked. Grant TTL: Increased from 3 to 15 minutes, configurable via POS Authorization Settings. Security: Longer TTL does not weaken grant scope; grants remain bound to session, document, action, and amount, and are single-use/revocable. |
| `cd8172f` | bug fix, risky: schema/patch/API/accounting | Rate limit: 20/min, scoped to IP + approver instead of IP only. Blank approver: Rejected before processing. PIN lockout: Now fail-closed if Redis/cache is unavailable. Cache outage bugs: Fixed; logging is now best-effort and non-blocking. 429 UX: Replaced Frappe’s technical message with a clear user-facing message. Verification: 63 backend + 36 frontend tests passed; 9/9 split guards; build clean. Trade-off: Redis outage blocks approvals intentionally for security. Deployment note: Ensure X-Forwarded-For preserves the real client IP behind any LB/CDN. |
| `a7b2bdd` | bug fix, risky: schema/patch/API/accounting | refactor(auth): fix authorization flow and remove app duplication |
| `d02f852` | feature, risky: schema/patch/API/accounting | Merge pull request #362 from NotAbdelrahmanelsayed/feat/cart-lifo-order |
| `626acef` | risky: schema/patch/API/accounting | IntegrationTestCase isn’t available in this Frappe version (frappe.tests doesn’t export it). That import was only in test_bank_deposits.py. |
| `37564f1` | maintenance/docs/merge | Rewrote test_split_smoke.py so it fails when the seam is broken, not when optional apps are missing. |
| `17d4137` | bug fix | Make split smoke tests take --site and fix apps path bootstrap order. |
| `a81cb0c` | maintenance/docs/merge | after_customer_insert now logs and continues on hook failure, matching the loyalty/bootstrap runners. |
| `8cebe05` | risky: schema/patch/API/accounting | Removed the unreachable block. Behavior is unchanged: leaves return immediately; group or missing names fall through to the next candidate, then any leaf, then "All Territories". |
| `3714e73` | maintenance/docs/merge | Pin same-SKU GWP carve/restore with a unit-tested helper. |
| `00e17f5` | maintenance/docs/merge | Done. Gift Pool / GWP no longer live in core cart. |
| `c6a3ced` | maintenance/docs/merge | Bump version from 1.17.0 to 2.0.0 |
| `3e44013` | risky: schema/patch/API/accounting | Done. `_resolve_pos_customer` now: |
| `9eac646` | risky: schema/patch/API/accounting | Moved _validate_pos_payment_accounts() to after super().validate(). |
| `aa5d4d0` | bug fix, risky: schema/patch/API/accounting | Fixed. The wallet MoP cache no longer lives forever without invalidation. |
| `9b69390` | bug fix, risky: schema/patch/API/accounting | fix: keep POS payment GL in company currency via base_amount |
| `67c4b3c` | bug fix, risky: schema/patch/API/accounting | fix: decide promotions ownership at call time, not import |
| `d565e20` | bug fix, risky: schema/patch/API/accounting | Merge pull request #371 from BrainWise-DEV/fix/product-image-path |
| `c0e912d` | bug fix, risky: schema/patch/API/accounting | fix(product-management): stop unchanged image paths blocking product saves |
| `45a998f` | maintenance/docs/merge | bump version to v2.0.0 |
| `e0a52c5` | bug fix, risky: schema/patch/API/accounting | Merge pull request #312 from NotAbdelrahmanelsayed/fix/credit-sale-closing-total |
| `b913978` | feature, risky: schema/patch/API/accounting | Merge remote-tracking branch 'upstream/develop' into feat/partial-payments-shift-reconciliation |
| `9041f9e` | feature, risky: schema/patch/API/accounting | Merge remote-tracking branch 'upstream/develop' into feat/cart-lifo-order |
| `380927c` | feature | feat: implement F4/F8/F9 keyboard shortcuts |
| `f5f4abf` | bug fix, risky: schema/patch/API/accounting | Merge pull request #3 from BrainWise-DEV/fix/credit-sale-closing-total-followup |
| `143374d` | risky: schema/patch/API/accounting | style: drop unused pos_profile lookup in get_pos_invoices |
| `5d4c16f` | risky: schema/patch/API/accounting | Enhance customer creation and offer validation in POS |
| `8b46a46` | bug fix, risky: schema/patch/API/accounting | Merge remote-tracking branch 'upstream/develop' into fix/credit-sale-closing-total-followup |
| `48ce436` | bug fix, risky: schema/patch/API/accounting | fix: track collected money alongside invoiced totals, not instead of them |
| `052ece5` | bug fix, risky: schema/patch/API/accounting | fix: net change_amount out of collected, scale taxes with paid ratio |
| `6e0b904` | feature, risky: schema/patch/API/accounting | feat: add Item Price test protection and support for extensible POS offer strategies |
| `1e53275` | feature, risky: schema/patch/API/accounting | feat: implement POS authorization gate system with action registry, validation rules, and grant management |
| `3c3a745` | maintenance/docs/merge | Enhance InvoiceCart and posCart for improved free item handling |
| `7898316` | risky: schema/patch/API/accounting | Enhance stock validation and invoice handling in POS |
| `c441209` | feature, risky: schema/patch/API/accounting | Enhance POS components with conditional rendering and new features |
| `0b932f9` | maintenance/docs/merge | Register AuthorizationDialog in generated Vue component types. |
| `d43f29c` | feature, risky: schema/patch/API/accounting | Add Magento registry, boot-gated Vue adapters, and desk JS yield on develop. |
| `7889034` | feature | feat: enhance offline batch and serial number management |
| `e2c3c42` | feature, risky: schema/patch/API/accounting | Merge remote-tracking branch 'upstream/develop' into feat/cart-lifo-order |
| `388db07` | bug fix, risky: schema/patch/API/accounting | Merge remote-tracking branch 'upstream/develop' into fix/credit-sale-closing-total |
| `0c59cc2` | feature, risky: schema/patch/API/accounting | Merge remote-tracking branch 'upstream/develop' into feat/partial-payments-shift-reconciliation |
| `32fad19` | bug fix, risky: schema/patch/API/accounting | fix: shift closing total reflects money collected, not invoiced |
| `df457a1` | feature, risky: schema/patch/API/accounting | feat(cart): add LIFO cart order setting (newest item on top) |
| `cb56e62` | bug fix, risky: schema/patch/API/accounting | fix(shift-closing): count partial-invoice payments in reconciliation |
