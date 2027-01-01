# Copyright (c) 2026, BrainWise and contributors
# For license information, please see license.txt

"""Tests for the UOM whole-number rule shipped with item payloads.

The phone quantity pad shows fractions only when the line's UOM allows them,
based on `UOM.must_be_whole_number`. `pos_next/api/items.py` exposes that rule
as `uom_whole_map` on every item it returns; these tests pin the helper that
builds it.
"""

import unittest

import frappe

from pos_next.api.items import _item_uom_whole_map, _uom_whole_flags


class TestUomWholeFlags(unittest.TestCase):
	whole = "_PNXT_TEST_WHOLE_UOM"
	fraction = "_PNXT_TEST_FRACTION_UOM"

	def setUp(self):
		for name, must_be_whole in ((self.whole, 1), (self.fraction, 0)):
			if frappe.db.exists("UOM", name):
				frappe.delete_doc("UOM", name, force=True)
			frappe.get_doc(
				{"doctype": "UOM", "uom_name": name, "must_be_whole_number": must_be_whole}
			).insert(ignore_permissions=True, set_name=name)

	def tearDown(self):
		# A plain transaction test: roll the set-up back instead of deleting, so
		# ERPNext never boots its own sample records for this class.
		frappe.db.rollback()

	def test_flags_follow_the_uom_master(self):
		flags = _uom_whole_flags([self.whole, self.fraction, "not-a-uom"])
		self.assertEqual(flags.get(self.whole), 1)
		self.assertEqual(flags.get(self.fraction), 0)
		self.assertNotIn("not-a-uom", flags)

	def test_map_covers_stock_uom_and_defaults_to_fractions(self):
		uoms = [{"uom": self.fraction, "conversion_factor": 0.5}]
		mapping = _item_uom_whole_map(uoms, stock_uom=self.whole)
		self.assertEqual(mapping.get(self.whole), 1)
		self.assertEqual(mapping.get(self.fraction), 0)
		self.assertEqual(_item_uom_whole_map(uoms, stock_uom=None, flags={}), {self.fraction: 0})
