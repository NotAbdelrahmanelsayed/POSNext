# Copyright (c) 2026, BrainWise and contributors
# For license information, please see license.txt

"""Sales and returns through the checkout, and what ERPNext posts for them.

Clients send money as positive amounts. ERPNext stores a POS return's payments with the return's
sign (``verify_payment_amount_is_negative``; ``make_return_doc`` does ``-1 * amount``), and derives
the paid amount, outstanding amount, GL entries and Payment Ledger Entries from the stored rows. The
sign conversion lives in the invoice controller, so the same refund gives the same books whichever
sign a client uses.
"""

import json
import random

import frappe
from frappe.tests.utils import FrappeTestCase
from frappe.utils import flt

from pos_next.api import invoices
from pos_next.tests.invoice_fixtures import build_invoice
from pos_next.tests.test_invoice_submit_performance import _SubmitPathBase

RATE, QTY = 10.0, 2  # sold: 2 units at 10 = 20


class _AccountingBase(_SubmitPathBase):
	def _sell(self):
		data = build_invoice(self.profile, self.items, 1)
		data["items"][0].update(qty=QTY, rate=RATE, price_list_rate=RATE)
		data["payments"] = [{"mode_of_payment": "Cash", "amount": QTY * RATE}]
		draft = invoices.update_invoice(json.dumps(data))
		invoices.submit_invoice(invoice=json.dumps(draft, default=str), data="{}")
		return frappe.get_doc("Sales Invoice", draft["name"])

	def _return(self, original, units=1, refund=None):
		"""Return ``units``; ``refund`` is the payment amount as the client sends it (None: no payment)."""
		row = original.items[0]
		payload = {
			"doctype": "Sales Invoice",
			"pos_profile": self.profile.name,
			"customer": original.customer,
			"company": original.company,
			"is_return": 1,
			"return_against": original.name,
			"update_outstanding_for_self": 0,
			"is_pos": 1,
			"update_stock": 1,
			"items": [
				{
					"item_code": row.item_code,
					"qty": -units,
					"rate": RATE,
					"warehouse": row.warehouse,
					"uom": row.uom,
					"conversion_factor": 1,
					"sales_invoice_item": row.name,
				}
			],
			"payments": [] if refund is None else [{"mode_of_payment": "Cash", "amount": refund}],
		}
		result = invoices.submit_invoice(invoice=json.dumps(payload), data="{}")
		return frappe.get_doc("Sales Invoice", result["name"])

	def _gl(self, voucher):
		"""{account: (debit, credit)} for a voucher, summed per account."""
		totals = {}
		for row in frappe.get_all(
			"GL Entry", filters={"voucher_no": voucher}, fields=["account", "debit", "credit"]
		):
			debit, credit = totals.get(row.account, (0.0, 0.0))
			totals[row.account] = (debit + row.debit, credit + row.credit)
		return totals

	def _cash_account(self, doc):
		return doc.payments[0].account

	def _receivable(self, doc):
		return doc.debit_to

	def _ple_total(self, voucher):
		return sum(frappe.get_all("Payment Ledger Entry", filters={"voucher_no": voucher}, pluck="amount"))

	def _assert_balanced(self, voucher):
		gl = self._gl(voucher)
		self.assertAlmostEqual(sum(d for d, _ in gl.values()), sum(c for _, c in gl.values()), places=2)


class TestASale(_AccountingBase):
	def test_a_cash_sale_debits_cash_and_credits_sales(self):
		sale = self._sell()
		gl = self._gl(sale.name)

		self.assertEqual(sale.grand_total, QTY * RATE)
		self.assertEqual(sale.paid_amount, QTY * RATE)
		self.assertEqual(sale.outstanding_amount, 0)
		self.assertEqual(sale.payments[0].amount, QTY * RATE)
		self.assertEqual(gl[self._cash_account(sale)], (QTY * RATE, 0))
		self.assertEqual(gl[sale.items[0].income_account], (0, QTY * RATE))
		self._assert_balanced(sale.name)
		self.assertAlmostEqual(self._ple_total(sale.name), 0, places=2)

	def test_a_sale_cannot_be_paid_with_a_negative_amount(self):
		"""The sign convention is ERPNext's: a sale's payments are positive. Only a return flips them."""
		data = build_invoice(self.profile, self.items, 1)
		data["payments"] = [{"mode_of_payment": "Cash", "amount": -RATE}]

		with self.assertRaises(frappe.ValidationError):
			invoices.submit_invoice(invoice=json.dumps(data), data="{}")


class TestACashRefund(_AccountingBase):
	def _assert_standard_cash_refund(self, ret, original, refunded=RATE):
		cash, receivable = self._cash_account(ret), self._receivable(ret)
		gl = self._gl(ret.name)

		# The document, as ERPNext stores a return
		self.assertEqual(ret.is_return, 1)
		self.assertEqual(ret.grand_total, -refunded)
		self.assertEqual(ret.paid_amount, -refunded)
		self.assertEqual(ret.payments[0].amount, -refunded)
		self.assertEqual(ret.payments[0].base_amount, -refunded)
		self.assertEqual(ret.outstanding_amount, 0)  # fully refunded: nothing left to settle
		self.assertEqual(ret.change_amount, 0)
		# The books: cash goes out (credit), revenue is reversed (debit)
		self.assertEqual(gl[cash], (0, refunded))
		self.assertEqual(gl[ret.items[0].income_account], (refunded, 0))
		self.assertEqual(gl[receivable], (refunded, refunded))  # credit note, then the refund against it
		self._assert_balanced(ret.name)
		# The ledger: the credit note and the refund cancel out, against the original invoice
		self.assertAlmostEqual(self._ple_total(ret.name), 0, places=2)
		for entry in frappe.get_all(
			"Payment Ledger Entry",
			filters={"voucher_no": ret.name},
			fields=["against_voucher_no", "delinked"],
		):
			self.assertEqual(entry.against_voucher_no, original.name)
			self.assertEqual(entry.delinked, 0)
		# The original: settled, now marked as credited
		original.reload()
		self.assertEqual(original.outstanding_amount, 0)
		self.assertEqual(original.status, "Credit Note Issued")

	def test_a_refund_sent_as_a_positive_amount(self):
		original = self._sell()

		ret = self._return(original, refund=RATE)

		self._assert_standard_cash_refund(ret, original)

	def test_a_refund_sent_negative_by_an_older_client_gives_the_same_result(self):
		original = self._sell()

		ret = self._return(original, refund=-RATE)

		self._assert_standard_cash_refund(ret, original)

	def test_both_signs_post_identical_books(self):
		first, second = self._sell(), self._sell()

		by_positive = self._return(first, refund=RATE)
		by_negative = self._return(second, refund=-RATE)

		self.assertEqual(self._gl(by_positive.name), self._gl(by_negative.name))
		self.assertEqual(
			(by_positive.grand_total, by_positive.paid_amount, by_positive.outstanding_amount),
			(by_negative.grand_total, by_negative.paid_amount, by_negative.outstanding_amount),
		)

	def test_the_stock_comes_back(self):
		original = self._sell()
		sold = frappe.get_all("Stock Ledger Entry", filters={"voucher_no": original.name}, pluck="actual_qty")

		ret = self._return(original, refund=RATE)

		returned = frappe.get_all("Stock Ledger Entry", filters={"voucher_no": ret.name}, pluck="actual_qty")
		self.assertEqual(sold, [-QTY])
		self.assertEqual(returned, [1])

	def test_a_second_partial_refund_leaves_the_rest_returnable(self):
		original = self._sell()

		self._return(original, units=1, refund=RATE)
		second = self._return(original, units=1, refund=RATE)

		self.assertEqual(second.paid_amount, -RATE)
		original.reload()
		self.assertEqual(original.outstanding_amount, 0)

	def test_a_refund_of_more_than_the_return_is_refused_whichever_sign_it_has(self):
		original = self._sell()

		for refund in (RATE + 5, -(RATE + 5)):
			with self.assertRaises(frappe.ValidationError, msg=str(refund)):
				self._return(original, refund=refund)


class TestAReturnWithoutRefund(_AccountingBase):
	"""The cashier adds the amount to the customer's balance instead of handing cash back."""

	def test_the_amount_stays_as_credit_on_the_customer_not_as_cash(self):
		original = self._sell()

		ret = self._return(original, refund=None)

		gl = self._gl(ret.name)
		self.assertEqual(ret.grand_total, -RATE)
		self.assertEqual(ret.paid_amount, 0)
		self.assertEqual(ret.outstanding_amount, -RATE)  # negative: owed to the customer
		self.assertEqual(gl[self._receivable(ret)], (0, RATE))
		self.assertEqual(gl[ret.items[0].income_account], (RATE, 0))
		self.assertFalse([a for a in gl if a.startswith("Cash")], "no cash moved")
		self._assert_balanced(ret.name)


class TestPartialReturns(_AccountingBase):
	"""Returns made one after another through the return screen: what each one offers and refunds."""

	def _sell_rows(self, *rows, paid, **fields):
		data = build_invoice(self.profile, self.items, len(rows))
		for line, row in zip(data["items"], rows, strict=True):
			line.update({"item_code": self.items[0].name, "price_list_rate": row["rate"], **row})
		data.update(payments=[{"mode_of_payment": "Cash", "amount": paid}], **fields)
		draft = invoices.update_invoice(json.dumps(data))
		invoices.submit_invoice(invoice=json.dumps(draft, default=str), data="{}")
		sale = frappe.get_doc("Sales Invoice", draft["name"])
		self.assertEqual(sale.grand_total, paid)
		return sale

	def _offered(self, sale):
		return invoices.prepare_return_invoice(sale.name)["items"]

	def _give_back(self, sale, *chosen):
		"""Return ``(offered row, qty)`` pairs and refund what the screen shows for them."""
		refund = sum(flt(qty * row["rate_with_tax"], 2) for row, qty in chosen)
		payload = {
			"doctype": "Sales Invoice",
			"pos_profile": self.profile.name,
			"customer": sale.customer,
			"company": sale.company,
			"is_return": 1,
			"return_against": sale.name,
			"update_outstanding_for_self": 0,
			"is_pos": 1,
			"update_stock": 1,
			"items": [
				{
					"item_code": row["item_code"],
					"item_name": row["item_name"],
					"qty": -qty,
					"rate": row["rate"],
					"warehouse": row["warehouse"],
					"uom": row["uom"],
					"conversion_factor": row["conversion_factor"],
					"sales_invoice_item": row["sales_invoice_item"],
					"serial_no": row["serial_no"],
					"use_serial_batch_fields": 1 if row["serial_no"] else 0,
				}
				for row, qty in chosen
			],
			"payments": [{"mode_of_payment": "Cash", "amount": refund}],
		}
		name = invoices.submit_invoice(invoice=json.dumps(payload), data="{}")["name"]
		ret = frappe.get_doc("Sales Invoice", name)
		self.assertAlmostEqual(ret.grand_total, -refund, places=2)
		self.assertAlmostEqual(ret.outstanding_amount, 0, places=2)
		return refund

	def _assert_quantities(self, row, original, returned, remaining):
		self.assertEqual(
			(row["original_qty"], row["already_returned"], row["remaining_qty"]),
			(original, returned, remaining),
		)

	def _assert_nothing_left(self, sale):
		with self.assertRaises(frappe.ValidationError):
			self._offered(sale)

	def _use_tax(self, inclusive):
		company = self.profile.company
		parent = frappe.db.get_value(
			"Account",
			{"company": company, "is_group": 1, "root_type": "Liability", "parent_account": ["is", "set"]},
			"name",
		)
		account = frappe.get_doc(
			{
				"doctype": "Account",
				"account_name": f"_PNXT Return Tax {frappe.generate_hash(length=6)}",
				"company": company,
				"parent_account": parent,
				"account_type": "Tax",
			}
		).insert(ignore_permissions=True)
		template = frappe.get_doc(
			{
				"doctype": "Sales Taxes and Charges Template",
				"title": account.account_name,
				"company": company,
				"taxes": [
					{
						"charge_type": "On Net Total",
						"account_head": account.name,
						"description": "Tax",
						"rate": 14,
						"included_in_print_rate": inclusive,
					}
				],
			}
		).insert(ignore_permissions=True)
		settings = frappe.db.get_value("POS Settings", {"pos_profile": self.profile.name})
		for doctype, name, field, value in (
			("POS Profile", self.profile.name, "taxes_and_charges", template.name),
			("POS Settings", settings, "tax_inclusive", inclusive),
		):
			before = frappe.db.get_value(doctype, name, field)
			self.addCleanup(frappe.db.set_value, doctype, name, field, before)
			frappe.db.set_value(doctype, name, field, value)

	def test_one_of_two_returned_leaves_one(self):
		sale = self._sell_rows({"qty": 2, "rate": 10}, paid=20)
		self._give_back(sale, (self._offered(sale)[0], 1))

		[row] = self._offered(sale)
		self._assert_quantities(row, original=2, returned=1, remaining=1)
		self._give_back(sale, (row, 1))
		self._assert_nothing_left(sale)

	def test_three_returns_until_nothing_is_left(self):
		sale = self._sell_rows({"qty": 4, "rate": 10}, paid=40)
		for returned, qty in ((0, 1), (1, 1), (2, 2)):
			[row] = self._offered(sale)
			self._assert_quantities(row, original=4, returned=returned, remaining=4 - returned)
			self._give_back(sale, (row, qty))
		self._assert_nothing_left(sale)

	def test_a_discounted_sale_refunds_what_was_paid(self):
		line_discount = {"qty": 4, "rate": 90, "price_list_rate": 100, "discount_percentage": 10}
		for name, row, fields in (
			("on the line", line_discount, {}),
			(
				"on the invoice",
				{"qty": 4, "rate": 100},
				{"discount_amount": 40, "apply_discount_on": "Grand Total"},
			),
		):
			with self.subTest(discount=name):
				sale = self._sell_rows(row, paid=360, **fields)
				first = self._give_back(sale, (self._offered(sale)[0], 1))
				[left] = self._offered(sale)
				self._assert_quantities(left, original=4, returned=1, remaining=3)
				second = self._give_back(sale, (left, 3))

				self.assertEqual((first, second), (90, 270))
				self._assert_nothing_left(sale)

	def test_the_tax_per_unit_stays_the_same_after_a_return(self):
		for inclusive, rate, fields in (
			(1, 114, {}),
			(0, 100, {}),
			(1, 124, {"discount_amount": 30, "apply_discount_on": "Grand Total"}),
		):
			with self.subTest(inclusive=inclusive, rate=rate):
				self._use_tax(inclusive)
				sale = self._sell_rows({"qty": 3, "rate": rate}, paid=342, **fields)
				refunds = []
				for qty in (1, 2):
					[row] = self._offered(sale)
					self.assertEqual((row["tax_per_unit"], row["rate_with_tax"]), (14, 114))
					refunds.append(self._give_back(sale, (row, qty)))
				self.assertEqual(refunds, [114, 228])
				self._assert_nothing_left(sale)

	def test_the_same_item_on_two_rows(self):
		self._use_tax(0)
		sale = self._sell_rows({"qty": 2, "rate": 100}, {"qty": 1, "rate": 200}, paid=456)
		first, second = self._offered(sale)
		self.assertEqual((first["rate_with_tax"], second["rate_with_tax"]), (114, 228))
		self._give_back(sale, (first, 1))

		first, second = self._offered(sale)
		self._assert_quantities(first, original=2, returned=1, remaining=1)
		self._assert_quantities(second, original=1, returned=0, remaining=1)
		self._give_back(sale, (second, 1))

		[left] = self._offered(sale)
		self.assertEqual(left["sales_invoice_item"], sale.items[0].name)
		self.assertEqual(left["rate_with_tax"], 114)  # not changed by the row that is fully returned
		self._give_back(sale, (left, 1))
		self._assert_nothing_left(sale)

	def test_a_row_sold_with_no_or_a_negative_quantity_is_not_offered(self):
		for qty in (0, -1):
			with self.subTest(qty=qty):
				sale = self._sell_rows({"qty": 2, "rate": 10}, {"qty": 1, "rate": 10}, paid=30)
				frappe.db.set_value("Sales Invoice Item", sale.items[1].name, "qty", qty)

				[found] = invoices.search_invoices_for_return(
					invoice_name=sale.name, company=sale.company
				)["invoices"]
				self.assertEqual([row["name"] for row in found["items"]], [sale.items[0].name])
				[row] = self._offered(sale)
				self._assert_quantities(row, original=2, returned=0, remaining=2)

	def test_a_unit_of_twelve(self):
		item = frappe.get_doc("Item", self.items[1].name)
		if not frappe.db.exists("UOM", "_PNXT Dozen"):
			frappe.get_doc({"doctype": "UOM", "uom_name": "_PNXT Dozen"}).insert(ignore_permissions=True)
		item.append("uoms", {"uom": "_PNXT Dozen", "conversion_factor": 12})
		item.save(ignore_permissions=True)
		sale = self._sell_rows(
			{"item_code": item.name, "qty": 3, "rate": 120, "uom": "_PNXT Dozen", "conversion_factor": 12},
			paid=360,
		)
		self._give_back(sale, (self._offered(sale)[0], 1))

		[row] = self._offered(sale)
		self._assert_quantities(row, original=3, returned=1, remaining=2)
		self.assertEqual(row["stock_qty"], -24)
		self._give_back(sale, (row, 2))
		self._assert_nothing_left(sale)

	def test_only_the_serial_numbers_still_with_the_customer_are_offered(self):
		phones = [str(random.randint(10**14, 10**15 - 1)) for _ in range(2)]
		item = frappe.get_doc(
			{
				"doctype": "Item",
				"item_code": f"_PNXT_TEST_SERIAL-{phones[0]}",
				"item_group": frappe.db.get_value("Item", self.items[0].name, "item_group"),
				"stock_uom": "Nos",
				"is_stock_item": 1,
				"has_serial_no": 1,
				"valuation_rate": 5,
			}
		).insert(ignore_permissions=True)
		frappe.get_doc(
			{
				"doctype": "Stock Entry",
				"stock_entry_type": "Material Receipt",
				"company": self.profile.company,
				"items": [
					{
						"item_code": item.name,
						"qty": 2,
						"basic_rate": 5,
						"t_warehouse": self.profile.warehouse,
						"serial_no": "\n".join(phones),
						"use_serial_batch_fields": 1,
					}
				],
			}
		).submit()
		sale = self._sell_rows(
			{
				"item_code": item.name,
				"item_name": item.item_name,
				"qty": 2,
				"rate": 100,
				"serial_no": "\n".join(phones),
				"use_serial_batch_fields": 1,
			},
			paid=200,
		)
		[row] = self._offered(sale)
		self.assertEqual(row["serial_no"].split("\n"), phones)
		self._give_back(sale, ({**row, "serial_no": phones[1]}, 1))

		[row] = self._offered(sale)
		self._assert_quantities(row, original=2, returned=1, remaining=1)
		self.assertEqual(row["serial_no"], phones[0])
		self._give_back(sale, (row, 1))
		self._assert_nothing_left(sale)


class TestReturnedQuantities(FrappeTestCase):
	"""The arithmetic both the return screen and the check of a return use."""

	def _sold(self, name, qty, factor=1):
		return frappe._dict(
			name=name, item_code="CODE-1", item_name="Blue cable", qty=qty, conversion_factor=factor
		)

	def _returned(self, row, qty, factor=1):
		return frappe._dict(
			item_code="CODE-1", sales_invoice_item=row, returned_qty=qty, conversion_factor=factor
		)

	def _check(self, sold, returned, row, qty):
		new = {"item_code": "CODE-1", "qty": -qty, "sales_invoice_item": row}
		return invoices._check_return_quantities("INV-1", sold, returned, [new])

	def test_a_return_in_another_unit_counts_in_the_unit_sold(self):
		returned = invoices._returned_per_row([self._sold("a", 2, 12)], [self._returned("a", 6)])
		self.assertEqual(returned, {"a": 0.5})

	def test_returns_without_a_row_link_count_once_over_the_rows_of_the_item(self):
		sold = [self._sold("a", 2), self._sold("b", 3)]
		self.assertEqual(
			invoices._returned_per_row(sold, [self._returned(None, 2), self._returned("a", 1)]),
			{"a": 2, "b": 1},
		)

	def test_fractions_can_be_returned_to_the_last_one(self):
		sold, returned = [self._sold("a", 0.3)], [self._returned("a", 0.1)]
		self.assertTrue(self._check(sold, returned, "a", 0.2)["valid"])
		self.assertFalse(self._check(sold, returned, "a", 0.201)["valid"])

	def test_a_refusal_names_the_item_not_its_code(self):
		sold = [self._sold("a", 2)]
		for row in ("a", None):
			result = self._check(sold, [self._returned("a", 1)], row, 2)
			self.assertFalse(result["valid"])
			self.assertIn("Blue cable", result["message"])
			self.assertNotIn("CODE-1", result["message"])
