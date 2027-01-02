# Copyright (c) 2026, BrainWise and contributors
# For license information, please see license.txt

"""A scanned stock item includes the same stock fields as an item-list row."""

import unittest
from unittest.mock import patch

from pos_next.api import items as items_api


class TestSearchByBarcodeStock(unittest.TestCase):
	def test_item_details_mark_stock_item_and_attach_available_quantity(self):
		with (
			patch.object(items_api.frappe.db, "get_value", side_effect=[{}, None, None, None]),
			patch.object(items_api, "erpnext_get_item_details", return_value={"rate": 12}),
			patch.object(items_api, "get_stock_availability", return_value=7),
			patch.object(items_api.frappe, "get_all", return_value=[]),
		):
			result = items_api.get_item_detail(
				{"item_code": "SAMPLE", "is_stock_item": 1}, warehouse="Main Warehouse"
			)

		self.assertEqual(result["is_stock_item"], 1)
		self.assertEqual(result["actual_qty"], 7)


if __name__ == "__main__":
	unittest.main()
