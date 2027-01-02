# Copyright (c) 2026, BrainWise and contributors
# For license information, please see license.txt

"""Focused tests for invoice paging and remaining return quantities."""

import json
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

import frappe

from pos_next.api import invoices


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


class TestPagePastReturnedInvoices(unittest.TestCase):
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

	def test_reads_past_fully_returned_rows_to_fill_page(self):
		_query, page, names = self._page(250, range(0, 200), limit=2)

		self.assertEqual(names, ["S-200", "S-201"])
		self.assertTrue(page["has_more"])
		self.assertEqual(json.loads(page["next_cursor"])[2], "S-201")

	def test_returns_no_more_when_only_returned_rows_remain(self):
		_query, page, names = self._page(150, range(2, 150), limit=2)

		self.assertEqual(names, ["S-0", "S-1"])
		self.assertFalse(page["has_more"])

	def test_full_last_page_has_no_more(self):
		_query, page, names = self._page(3, [], limit=3)

		self.assertEqual(len(names), 3)
		self.assertFalse(page["has_more"])

	def test_scan_cap_returns_cursor_for_next_request(self):
		scan = invoices.RETURN_SCAN_ROWS * invoices.RETURN_SCAN_MAX
		query, page, names = self._page(scan + 5, range(0, scan), limit=2)

		self.assertEqual(names, [])
		self.assertEqual(query.reads, invoices.RETURN_SCAN_MAX)
		self.assertTrue(page["has_more"])
		self.assertEqual(json.loads(page["next_cursor"])[2], f"S-{scan - 1}")

		_query, page, names = self._page(scan + 5, range(0, scan), cursor=page["next_cursor"], limit=2)
		self.assertEqual(names, [f"S-{scan}", f"S-{scan + 1}"])

	def test_page_size_is_clamped(self):
		self.assertEqual(len(self._page(300, [], limit=100000)[2]), invoices.RETURN_PAGE_MAX)
		self.assertEqual(len(self._page(300, [], limit=-1)[2]), 1)

	def test_pages_have_no_gaps_or_repeats(self):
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

	def test_malformed_cursor_is_rejected(self):
		for cursor in ("50", "not json", "{}", json.dumps(["2026-01-01", "yesterday", "S-1"])):
			with self.subTest(cursor=cursor), self.assertRaises(frappe.ValidationError):
				invoices._read_return_cursor(cursor)

	def test_search_under_two_characters_does_not_query(self):
		with patch.object(invoices.frappe, "qb") as qb:
			self.assertEqual(invoices.search_invoice_by_number(" a "), [])
			qb.DocType.assert_not_called()

	def test_remaining_return_quantities_are_tracked_per_original_row(self):
		rows = [
			SimpleNamespace(name="ROW-1", item_code="ITEM", qty=3, conversion_factor=1),
			SimpleNamespace(name="ROW-2", item_code="ITEM", qty=2, conversion_factor=1),
		]
		returns = [
			SimpleNamespace(
				item_code="ITEM", sales_invoice_item="ROW-1", returned_qty=2, conversion_factor=1
			),
		]

		self.assertEqual(invoices._returned_per_row(rows, returns), {"ROW-1": 2.0, "ROW-2": 0.0})

	def test_unlinked_legacy_returns_are_allocated_once_in_row_order(self):
		rows = [
			SimpleNamespace(name="ROW-1", item_code="ITEM", qty=3, conversion_factor=1),
			SimpleNamespace(name="ROW-2", item_code="ITEM", qty=2, conversion_factor=1),
		]
		returns = [
			SimpleNamespace(item_code="ITEM", sales_invoice_item=None, returned_qty=4, conversion_factor=1),
		]

		self.assertEqual(invoices._returned_per_row(rows, returns), {"ROW-1": 3.0, "ROW-2": 1.0})

	def test_submitted_return_locks_original_before_reading_committed_returns(self):
		invoice_query = Mock()
		invoice_query.select.return_value = invoice_query
		invoice_query.where.return_value = invoice_query
		invoice_query.run.return_value = [frappe._dict(pos_profile=None, posting_date="2026-01-02")]
		items_query = Mock()
		items_query.select.return_value = items_query
		items_query.where.return_value = items_query
		items_query.orderby.return_value = items_query
		items_query.run.return_value = []
		returned_query = object()

		with (
			patch.object(invoices.frappe.db, "get_value") as get_value,
			patch.object(invoices.frappe.db, "db_type", "mariadb"),
			patch.object(invoices.frappe.qb, "DocType"),
			patch.object(invoices.frappe.qb, "from_", side_effect=[invoice_query, items_query]),
			patch.object(invoices, "_returned_qty_query", return_value=returned_query),
			patch.object(invoices, "_read_committed", return_value=[]) as read_committed,
			patch.object(invoices, "_check_return_quantities", return_value={"valid": True}) as check,
		):
			result = invoices._validate_return_items("SINV-1", [], lock=True)

		get_value.assert_called_once_with("Sales Invoice", "SINV-1", "name", for_update=True)
		read_committed.assert_called_once_with(returned_query)
		check.assert_called_once_with("SINV-1", [], [], [])
		self.assertEqual(result, {"valid": True})


if __name__ == "__main__":
	unittest.main()
