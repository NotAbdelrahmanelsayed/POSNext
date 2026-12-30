# Copyright (c) 2026, BrainWise and contributors
# For license information, please see license.txt

"""Customer receivables collection through native ERPNext Payment Entries."""

import hashlib
import json
import math

import frappe
from frappe import _
from frappe.utils import flt, nowdate

from pos_next.api.security import ensure_desk_user, ensure_pos_user, is_pos_supervisor


def _profile_and_shift(pos_profile, pos_opening_shift, user):
	ensure_pos_user(pos_profile, user)
	profile = frappe.get_doc("POS Profile", pos_profile)
	shift = frappe.get_doc("POS Opening Shift", pos_opening_shift)
	if shift.status != "Open" or shift.docstatus != 1:
		frappe.throw(_("An open POS shift is required"), frappe.ValidationError)
	if shift.pos_profile != pos_profile:
		frappe.throw(_("POS Opening Shift does not match POS Profile"), frappe.ValidationError)
	if shift.user != user and not is_pos_supervisor(user):
		frappe.throw(_("You cannot collect payment on another user's shift"), frappe.PermissionError)
	return profile, shift


def _invoices(customer, company, lock=False):
	if not frappe.has_permission("Sales Invoice", "read"):
		frappe.throw(_("You do not have permission to read Sales Invoices"), frappe.PermissionError)
	query = frappe.qb.from_(frappe.qb.DocType("Sales Invoice")).select(
		"name", "outstanding_amount", "debit_to", "currency", "posting_date"
	).where(
		(frappe.qb.DocType("Sales Invoice").customer == customer)
		& (frappe.qb.DocType("Sales Invoice").company == company)
		& (frappe.qb.DocType("Sales Invoice").docstatus == 1)
		& (frappe.qb.DocType("Sales Invoice").outstanding_amount > 0)
	).orderby("posting_date").orderby("name")
	if lock:
		query = query.for_update()
	rows = query.run(as_dict=True)
	for row in rows:
		frappe.has_permission("Sales Invoice", "read", row.name, throw=True)
		frappe.has_permission("Company", "read", company, throw=True)
	return rows


def _validated_amount(amount):
	try:
		value = float(amount)
	except (TypeError, ValueError):
		frappe.throw(_("Enter a valid payment amount"), frappe.ValidationError)
	if not math.isfinite(value) or value <= 0:
		frappe.throw(_("Payment amount must be greater than zero"), frappe.ValidationError)
	value = flt(value, 2)
	if value <= 0:
		frappe.throw(_("Payment amount must be greater than zero"), frappe.ValidationError)
	return value


def _set_preserved_remarks(entry, remarks):
	"""Keep the explicit remarks through ERPNext's Payment Entry validation hooks."""
	entry.custom_remarks = 1
	entry.remarks = remarks


@frappe.whitelist()
def get_customer_due_summary(customer, pos_profile, company=None):
	user = ensure_desk_user()
	profile = frappe.get_doc("POS Profile", pos_profile)
	ensure_pos_user(pos_profile, user)
	if not customer:
		frappe.throw(_("Customer is required"))
	frappe.has_permission("Customer", "read", customer, throw=True)
	company = company or profile.company
	if company != profile.company:
		frappe.throw(_("Company does not match POS Profile"), frappe.ValidationError)
	frappe.has_permission("Company", "read", company, throw=True)
	rows = _invoices(customer, company)
	currency = profile.currency or frappe.db.get_value("Company", company, "default_currency")
	if currency != frappe.db.get_value("Company", company, "default_currency"):
		frappe.throw(_("Customer dues collection requires the company currency"), frappe.ValidationError)
	if any(row.currency != currency for row in rows):
		frappe.throw(_("Outstanding invoices must use the POS Profile currency"), frappe.ValidationError)
	return {
		"customer": customer,
		"company": company,
		"currency": currency,
		"total_outstanding": flt(sum(flt(row.outstanding_amount) for row in rows)),
		"invoices": [
			{"name": row.name, "outstanding_amount": flt(row.outstanding_amount), "posting_date": row.posting_date}
			for row in rows
		],
		"payment_methods": [row.mode_of_payment for row in profile.payments if row.mode_of_payment],
	}


@frappe.whitelist()
def pay_customer_due(customer, pos_profile, pos_opening_shift, mode_of_payment, amount, reference_no=None, request_id=None):
	user = ensure_desk_user()
	profile, shift = _profile_and_shift(pos_profile, pos_opening_shift, user)
	if not customer:
		frappe.throw(_("Customer is required"))
	frappe.has_permission("Customer", "read", customer, throw=True)
	if frappe.db.get_value("Customer", customer, "disabled"):
		frappe.throw(_("Customer is disabled"), frappe.ValidationError)
	company = profile.company
	frappe.has_permission("Company", "read", company, throw=True)
	if shift.company and shift.company != company:
		frappe.throw(_("Company does not match POS Profile"), frappe.ValidationError)
	if not any(row.mode_of_payment == mode_of_payment for row in profile.payments):
		frappe.throw(_("Payment method is not allowed for this POS Profile"), frappe.PermissionError)
	mode = frappe.get_doc("Mode of Payment", mode_of_payment)
	if mode.enabled == 0:
		frappe.throw(_("Payment method is disabled"), frappe.ValidationError)
	account = next((row.default_account for row in mode.accounts if row.company == company and row.default_account), None)
	if not account or frappe.db.get_value("Account", account, "company") != company:
		frappe.throw(_("Payment method has no account for this company"), frappe.ValidationError)
	amount = _validated_amount(amount)
	if request_id:
		request_id = str(request_id).strip()
		if len(request_id) > 140:
			frappe.throw(_("Request ID is too long"), frappe.ValidationError)
	if reference_no and request_id:
		frappe.throw(_("Use either a reference number or a request ID"), frappe.ValidationError)
	rows = _invoices(customer, company, lock=True)
	currency = profile.currency or frappe.db.get_value("Company", company, "default_currency")
	company_currency = frappe.db.get_value("Company", company, "default_currency")
	if currency != company_currency:
		frappe.throw(_("Customer dues collection requires the company currency"), frappe.ValidationError)
	if any(row.currency != currency for row in rows):
		frappe.throw(_("Outstanding invoices must use the POS Profile currency"), frappe.ValidationError)
	if request_id:
		payload = [user, company, pos_profile, pos_opening_shift, customer, mode_of_payment, f"{amount:.2f}", currency, "Receive"]
		digest = hashlib.sha256(json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()
		marker = f"[POS_DUE_REQ:{request_id}:{digest}]"
		lock_name = "pos_due_" + hashlib.sha256(f"{company}:{request_id}".encode()).hexdigest()[:48]
		acquired = frappe.db.sql("SELECT GET_LOCK(%s, 10)", lock_name, as_list=True)
		if not acquired or acquired[0][0] != 1:
			frappe.throw(_("Another payment request is being processed; try again"), frappe.ValidationError)
		prior = frappe.db.sql(
			"""SELECT name, remarks FROM `tabPayment Entry`
			WHERE company = %(company)s AND remarks LIKE %(marker)s AND docstatus = 1
			ORDER BY creation LIMIT 1 FOR UPDATE""",
			{"company": company, "marker": f"%[POS_DUE_REQ:{request_id}:%"},
			as_list=True,
		)
		if prior:
			if marker not in prior[0][1]:
				frappe.db.sql("SELECT RELEASE_LOCK(%s)", lock_name)
				frappe.throw(_("Duplicate request ID with different payment details"), frappe.ValidationError)
			prior_doc = frappe.get_doc("Payment Entry", prior[0][0])
			frappe.has_permission("Payment Entry", "read", prior_doc.name, throw=True)
			if prior_doc.party != customer or prior_doc.company != company or prior_doc.mode_of_payment != mode_of_payment or prior_doc.paid_to != account:
				frappe.db.sql("SELECT RELEASE_LOCK(%s)", lock_name)
				frappe.throw(_("Duplicate request ID with different payment details"), frappe.ValidationError)
			frappe.db.sql("SELECT RELEASE_LOCK(%s)", lock_name)
			return _receipt(prior_doc.name, customer, company)
	total = flt(sum(flt(row.outstanding_amount) for row in rows), 2)
	if amount > total:
		frappe.throw(_("Payment exceeds the customer's outstanding balance"), frappe.ValidationError)
	if not rows:
		frappe.throw(_("Customer has no outstanding invoices"), frappe.ValidationError)
	if frappe.db.get_value("Account", account, "account_currency") not in (None, "", currency):
		frappe.throw(_("Deposit account currency must match the POS Profile currency"), frappe.ValidationError)
	receivable_accounts = {row.debit_to for row in rows}
	accounts = frappe.get_all("Account", filters={"name": ["in", list(receivable_accounts)]}, fields=["name", "company", "account_currency"])
	account_by_name = {row.name: row for row in accounts}
	if any(
		name not in account_by_name
		or account_by_name[name].company != company
		or (account_by_name[name].account_currency and account_by_name[name].account_currency != currency)
		for name in receivable_accounts
	):
		frappe.throw(_("Outstanding invoices use an incompatible receivable account"), frappe.ValidationError)
	from erpnext.accounts.doctype.payment_entry.payment_entry import get_payment_entry

	remaining = amount
	allocations = []
	for invoice in rows:
		if remaining <= 0:
			break
		allocated = min(remaining, flt(invoice.outstanding_amount, 2))
		allocations.append((invoice, allocated))
		remaining = flt(remaining - allocated, 2)
	entry = get_payment_entry("Sales Invoice", allocations[0][0].name, party_amount=amount, bank_account=account)
	entry.payment_type = "Receive"
	entry.party_type = "Customer"
	entry.party = customer
	entry.company = company
	entry.mode_of_payment = mode_of_payment
	entry.paid_to = account
	entry.paid_amount = amount
	entry.received_amount = amount
	if entry.paid_from_account_currency != currency or entry.paid_to_account_currency != currency:
		frappe.throw(_("Payment accounts must use the POS Profile currency"), frappe.ValidationError)
	entry.source_exchange_rate = 1
	entry.target_exchange_rate = 1
	entry.reference_no = pos_opening_shift
	entry.reference_date = nowdate()
	remarks = _("Customer dues collected at POS shift {0}").format(pos_opening_shift)
	if reference_no:
		remarks += f"\n{_('Reference')}: {reference_no}"
	if request_id:
		remarks += f"\n{marker}"
	_set_preserved_remarks(entry, remarks)
	entry.references = []
	for invoice, allocated in allocations:
		from erpnext.accounts.doctype.payment_entry.payment_entry import get_reference_details
		ref = get_reference_details("Sales Invoice", invoice.name, currency, "Customer", customer)
		terms = frappe.get_all("Payment Schedule", filters={"parent": invoice.name, "parenttype": "Sales Invoice", "outstanding": [">", 0]}, fields=["payment_term", "outstanding"], order_by="due_date asc, idx asc")
		term_left = allocated
		if terms:
			for term in terms:
				term_amount = min(term_left, flt(term.outstanding, 2))
				if term_amount <= 0:
					continue
				entry.append("references", {"reference_doctype": "Sales Invoice", "reference_name": invoice.name, "account": invoice.debit_to, "allocated_amount": term_amount, "payment_term": term.payment_term})
				term_left = flt(term_left - term_amount, 2)
				if term_left <= 0:
					break
		if term_left > 0:
			entry.append("references", {"reference_doctype": "Sales Invoice", "reference_name": invoice.name, "account": ref.account or invoice.debit_to, "allocated_amount": term_left})
	entry.insert()
	entry.submit()
	if request_id:
		frappe.db.sql("SELECT RELEASE_LOCK(%s)", lock_name)
	return {
		"payment_entry": entry.name,
		"paid_amount": amount,
		"remaining_balance": flt(total - amount, 2),
		"allocated_invoices": [{"invoice": row.name, "amount": allocated} for row, allocated in allocations],
		"currency": currency,
	}


def _receipt(payment_entry, customer, company):
	entry = frappe.get_doc("Payment Entry", payment_entry)
	frappe.has_permission("Payment Entry", "read", entry.name, throw=True)
	return {
		"payment_entry": entry.name,
		"paid_amount": flt(entry.paid_amount),
		"remaining_balance": flt(sum(flt(row.outstanding_amount) for row in _invoices(customer, company)), 2),
		"allocated_invoices": [{"invoice": row.reference_name, "amount": flt(row.allocated_amount)} for row in entry.references],
		"currency": entry.paid_from_account_currency,
	}
