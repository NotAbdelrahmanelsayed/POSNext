# Copyright (c) 2026, BrainWise and contributors
# For license information, please see license.txt

"""A scanned item shows its stock like the same item in the item list."""

import frappe
from frappe.tests.utils import FrappeTestCase

from pos_next.api import items as items_api
from pos_next.tests.invoice_fixtures import create_pos_profile, create_stocked_items


class TestSearchByBarcodeStock(FrappeTestCase):
	def test_a_scanned_stock_item_carries_the_stock_the_list_shows(self):
		profile = create_pos_profile()
		code = create_stocked_items(profile, 1, prefix="_PNXT_SCAN_ITEM")[0].name

		scanned = items_api.search_by_barcode(code, profile.name)
		[listed] = [
			row for row in items_api.get_items(profile.name, search_term=code) if row["item_code"] == code
		]

		self.assertEqual(scanned["is_stock_item"], 1)
		self.assertEqual(scanned["actual_qty"], 100000)
		self.assertEqual(
			(scanned["is_stock_item"], scanned["actual_qty"]),
			(listed["is_stock_item"], listed["actual_qty"]),
		)
