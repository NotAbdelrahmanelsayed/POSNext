# Copyright (c) 2026, BrainWise and contributors
# For license information, please see license.txt

"""A scanned item shows its stock like the same item in the item list."""

from unittest.mock import patch

import frappe

from pos_next.api import items as items_api
from pos_next.tests.invoice_fixtures import create_stocked_items
from pos_next.tests.test_invoice_submit_performance import _SubmitPathBase


class TestSearchByBarcodeStock(_SubmitPathBase):
	def test_a_scanned_stock_item_carries_the_stock_the_list_shows(self):
		code = create_stocked_items(self.profile, 1, prefix="_PNXT_SCAN_ITEM")[0].name

		scanned = items_api.search_by_barcode(code, self.profile.name)
		[listed] = [
			row
			for row in items_api.get_items(self.profile.name, search_term=code)
			if row["item_code"] == code
		]

		self.assertEqual(scanned["is_stock_item"], 1)
		self.assertEqual(scanned["actual_qty"], 100000)
		self.assertEqual(
			(scanned["is_stock_item"], scanned["actual_qty"]),
			(listed["is_stock_item"], listed["actual_qty"]),
		)

	def test_unknown_barcode_preserves_not_found_without_logging_server_error(self):
		with patch.object(frappe, "log_error") as log_error:
			with self.assertRaises(frappe.DoesNotExistError):
				items_api.search_by_barcode("_PNXT_UNKNOWN_SCAN_CODE", self.profile.name)
			log_error.assert_not_called()
