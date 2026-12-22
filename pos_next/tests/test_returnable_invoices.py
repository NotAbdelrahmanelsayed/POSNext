# Copyright (c) 2026, BrainWise and contributors
# For license information, please see license.txt

"""The return dialog's list: paging past fully returned invoices, search, and what is never listed.

The list is not limited to one profile, so the site's own invoices are in it too. Tests that count
rows therefore search for the customers and the item created by the base class.
"""

import json
from unittest.mock import patch

import frappe
from frappe.utils import add_days, getdate, nowdate

from pos_next.api import invoices
from pos_next.tests.invoice_fixtures import create_stocked_items
from pos_next.tests.test_get_invoices import _HistoryBase

ALPHA = "GI Alpha"
BARCODE = "PNXT-ri-000123"


class _FakeQuery:
	"""Rows 0..count-1, read after a position and with a limit like the real query."""

	def __init__(self, count):
		self.rows = [
			{"name": f"S-{i}", "posting_date": "2026-01-10", "creation": "2026-01-10 10:00:00.000001"}
			for i in range(count)
		]
		self.start = 0
		self.size = 0
		self.reads = 0

	def where(self, position):
		self.start = int(position[2].removeprefix("S-")) + 1
		return self

	def limit(self, size):
		self.size = size
		return self

	def run(self, as_dict=True):
		self.reads += 1
		return [dict(row) for row in self.rows[self.start : self.start + self.size]]


class TestPagePastReturnedInvoices(_HistoryBase):
	def _page(self, count, returned, **kwargs):
		query = _FakeQuery(count)
		names = {f"S-{i}" for i in returned}
		with (
			patch.object(
				invoices, "_filter_fully_returned", lambda rows: [r for r in rows if r["name"] not in names]
			),
			patch.object(invoices, "_after_position", lambda position: position),
		):
			page = invoices._page_returnable(query, **kwargs)
		return query, page, [row["name"] for row in page["invoices"]]

	def test_reads_on_when_the_first_rows_are_all_returned(self):
		_query, page, names = self._page(250, range(0, 200), limit=2)

		self.assertEqual(names, ["S-200", "S-201"])
		self.assertTrue(page["has_more"])
		self.assertEqual(json.loads(page["next_cursor"])[2], "S-201")

	def test_no_more_when_only_returned_invoices_are_left(self):
		_query, page, names = self._page(150, range(2, 150), limit=2)

		self.assertEqual(names, ["S-0", "S-1"])
		self.assertFalse(page["has_more"])

	def test_a_full_last_page_has_no_more(self):
		_query, page, names = self._page(3, [], limit=3)

		self.assertEqual(len(names), 3)
		self.assertFalse(page["has_more"])

	def test_one_request_reads_a_limited_number_of_rows(self):
		scan = invoices.RETURN_SCAN_ROWS * invoices.RETURN_SCAN_MAX
		query, page, names = self._page(scan + 5, range(0, scan), limit=2)

		self.assertEqual(names, [])
		self.assertEqual(query.reads, invoices.RETURN_SCAN_MAX)
		self.assertTrue(page["has_more"])  # not finished: go on from next_cursor
		self.assertEqual(json.loads(page["next_cursor"])[2], f"S-{scan - 1}")

		_query, page, names = self._page(scan + 5, range(0, scan), cursor=page["next_cursor"], limit=2)
		self.assertEqual(names, [f"S-{scan}", f"S-{scan + 1}"])

	def test_the_page_size_is_kept_between_1_and_the_maximum(self):
		self.assertEqual(len(self._page(300, [], limit=100000)[2]), invoices.RETURN_PAGE_MAX)
		self.assertEqual(len(self._page(300, [], limit=-1)[2]), 1)

	def test_pages_follow_each_other_without_gaps_or_repeats(self):
		returned = [0, 1, 5, 6, 7, 11]
		seen, cursor, more = [], "", True
		for _request in range(20):
			_query, page, names = self._page(12, returned, cursor=cursor, limit=2)
			seen += names
			cursor, more = page["next_cursor"], page["has_more"]
			if not more:
				break

		self.assertFalse(more)
		self.assertEqual(seen, [f"S-{i}" for i in range(12) if i not in returned])


class TestReturnableList(_HistoryBase):
	def test_without_a_cursor_the_answer_is_still_a_list(self):
		rows = invoices.get_returnable_invoices(limit=2)

		self.assertIsInstance(rows, list)
		self.assertEqual(len(rows), 2)
		self.assertIsInstance(invoices.search_invoice_by_number(ALPHA), list)
		self.assertEqual(invoices.search_invoice_by_number("a"), [])

	def test_the_next_page_has_other_invoices(self):
		first = invoices.get_returnable_invoices(limit=2, cursor="")
		second = invoices.get_returnable_invoices(limit=2, cursor=first["next_cursor"])

		self.assertTrue(first["has_more"])
		names = [row["name"] for row in first["invoices"] + second["invoices"]]
		self.assertEqual(len(set(names)), 4)

	def test_a_malformed_cursor_is_refused(self):
		day, moment = "2026-01-10", "2026-01-10 10:00:00.000001"
		for cursor in (
			"50",
			"not json",
			"{}",
			json.dumps([day, moment]),
			json.dumps(["2026-13-01", moment, "S-1"]),
			json.dumps([day, "yesterday", "S-1"]),
			json.dumps([day, moment + "+02:00", "S-1"]),
			json.dumps([day, moment, 1]),
			json.dumps([day, moment, ""]),
			[day, moment, "S-1"],
		):
			with self.subTest(cursor=cursor), self.assertRaises(frappe.ValidationError):
				invoices.get_returnable_invoices(cursor=cursor)

	def test_the_return_period_still_limits_the_list(self):
		real_get_value = frappe.db.get_value

		def two_days(doctype, *args, **kwargs):
			return 2 if doctype == "POS Settings" else real_get_value(doctype, *args, **kwargs)

		with patch.object(frappe.db, "get_value", two_days):
			page = invoices.get_returnable_invoices(limit=100, pos_profile=self.profile.name, cursor="")

		oldest = getdate(add_days(nowdate(), -2))
		self.assertTrue(page["invoices"])
		self.assertTrue(all(getdate(row["posting_date"]) >= oldest for row in page["invoices"]))
		self.assertNotIn(self.a, [row["name"] for row in page["invoices"]])


class TestReturnableSearch(_HistoryBase):
	@classmethod
	def setUpClass(cls):
		super().setUpClass()
		shared_items = cls.items
		cls.items = create_stocked_items(cls.profile, 1, prefix="_PNXT_RI_ITEM")
		item = frappe.get_doc("Item", cls.items[0].name)
		item.append("barcodes", {"barcode": BARCODE})
		item.save(ignore_permissions=True)
		cls.item_sale = cls._sale(cls.beta, days_ago=4, lines=1)
		cls.items = shared_items

	def _search(self, term, **kwargs):
		page = invoices.search_invoice_by_number(term, cursor=kwargs.pop("cursor", ""), **kwargs)
		return page, [row["name"] for row in page["invoices"]]

	def _return_all(self, name):
		original = frappe.get_doc("Sales Invoice", name)
		payload = {
			"doctype": "Sales Invoice",
			"pos_profile": original.pos_profile,
			"customer": original.customer,
			"company": original.company,
			"is_return": 1,
			"return_against": name,
			"update_outstanding_for_self": 0,
			"is_pos": 1,
			"update_stock": 1,
			"items": [
				{
					"item_code": row.item_code,
					"item_name": row.item_name,
					"qty": -row.qty,
					"rate": row.rate,
					"warehouse": row.warehouse,
					"uom": row.uom,
					"conversion_factor": 1,
					"sales_invoice_item": row.name,
				}
				for row in original.items
			],
			"payments": [{"mode_of_payment": "Cash", "amount": -original.grand_total}],
		}
		return invoices.submit_invoice(invoice=json.dumps(payload), data="{}")["name"]

	def test_by_customer_name_newest_first(self):
		page, names = self._search(ALPHA)

		self.assertEqual(names, [self.other_profile, self.c, self.a])
		self.assertFalse(page["has_more"])

	def test_drafts_cancelled_and_non_pos_sales_are_never_found(self):
		for name in (self.d, self.not_pos, self.cancelled):
			self.assertEqual(self._search(name)[1], [])

	def test_by_invoice_number(self):
		self.assertEqual(self._search(self.b)[1], [self.b])

	def test_by_item_name(self):
		self.assertEqual(self._search("PNXT_RI_ITEM")[1], [self.item_sale])

	def test_by_exact_barcode_only(self):
		self.assertEqual(self._search(BARCODE)[1], [self.item_sale])
		self.assertEqual(self._search(BARCODE[:-1])[1], [])
		self.assertEqual(self._search(BARCODE.upper())[1], [])

	def test_wildcards_are_plain_text(self):
		for term in ("GI%Alpha", "GI_Alpha", "%%%", "___", "GI\\Alpha", "' OR 1=1 -- "):
			self.assertEqual(self._search(term)[1], [], term)

	def test_matches_are_paged_past_a_returned_sale(self):
		returned = self._return_all(self.c)

		with patch.object(invoices, "RETURN_SCAN_ROWS", 1):
			first, first_names = self._search(ALPHA, limit=1)
			second, second_names = self._search(ALPHA, limit=1, cursor=first["next_cursor"])

		self.assertEqual(first_names, [self.other_profile])
		self.assertTrue(first["has_more"])
		self.assertEqual(second_names, [self.a])
		self.assertFalse(second["has_more"])
		self.assertEqual(self._search(returned)[1], [])

	def test_two_characters_are_enough(self):
		self.assertTrue(self._search("GI")[1])

	def test_an_invoice_cancelled_between_pages_hides_no_other(self):
		first, first_names = self._search(ALPHA, limit=2)
		self.assertEqual(first_names, [self.other_profile, self.c])
		frappe.db.set_value("Sales Invoice", self.other_profile, "docstatus", 2)

		second, second_names = self._search(ALPHA, limit=2, cursor=first["next_cursor"])

		self.assertEqual(second_names, [self.a])
		self.assertFalse(second["has_more"])

	def test_microseconds_and_names_separate_sales_through_the_json_answer(self):
		moments = {self.a: "000003", self.b: "000002", self.c: "000002", self.other_profile: "000001"}
		for name, micro in moments.items():
			values = {
				"posting_date": nowdate(),
				"creation": f"2026-01-10 10:00:00.{micro}",
				"customer_name": "_PNXT GI Same Day",
			}
			frappe.db.set_value("Sales Invoice", name, values, update_modified=False)

		seen, cursor = [], ""
		for _request in range(6):
			page, names = self._search("GI Same Day", limit=1, cursor=cursor)
			seen += names
			if not page["has_more"]:
				break
			cursor = json.loads(frappe.as_json(page))["next_cursor"]

		self.assertEqual(seen, [self.a, *sorted((self.b, self.c), reverse=True), self.other_profile])
