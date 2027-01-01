# Copyright (c) 2026, BrainWise and contributors
# For license information, please see license.txt

"""Tests for the UOM whole-number rule shipped with item payloads.

The phone quantity pad shows fractions only when the line's UOM allows them,
based on `UOM.must_be_whole_number`. `pos_next/api/items.py` exposes that rule
as `uom_whole_map` on every item it returns; these tests pin the helper that
builds it.
"""

import types
import unittest
from unittest import mock

import frappe

from pos_next.api.items import _item_uom_whole_map, _uom_whole_flags, get_item_variants


class _FakeQuery:
	def __init__(self, results):
		self._results = results

	def select(self, *args, **kwargs):
		return self

	def where(self, *args, **kwargs):
		return self

	def orderby(self, *args, **kwargs):
		return self

	def run(self, *args, **kwargs):
		return self._results


class _FakeQB:
	def __init__(self, batches):
		self._batches = iter(batches)

	def from_(self, table):
		return _FakeQuery(next(self._batches))

	def DocType(self, *args, **kwargs):
		# items.py builds table columns (`.name.as_()`, `==`, `.isin()`) before
		# it reaches `from_`; a MagicMock absorbs all of them.
		return mock.MagicMock()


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

	def test_map_with_flags_does_not_query(self):
		uoms = [{"uom": "Meter", "conversion_factor": 1}]
		with mock.patch("pos_next.api.items._uom_whole_flags") as flags:
			mapping = _item_uom_whole_map(
				uoms, stock_uom="Nos", flags={"Meter": 0, "Nos": 1}
			)
		flags.assert_not_called()
		self.assertEqual(mapping, {"Meter": 0, "Nos": 1})

	def test_get_item_variants_fetches_flags_once(self):
		variants = [
			{"item_code": "V1", "item_name": "V1", "stock_uom": "Nos"},
			{"item_code": "V2", "item_name": "V2", "stock_uom": "Meter"},
			{"item_code": "V3", "item_name": "V3", "stock_uom": "Nos"},
		]
		uoms = [
			{"parent": "V1", "uom": "Box", "conversion_factor": 10},
			{"parent": "V2", "uom": "Cm", "conversion_factor": 0.01},
		]
		profile = types.SimpleNamespace(warehouse="WH", selling_price_list="Standard")
		qb = _FakeQB([variants, uoms, []])
		flags_map = {"Nos": 1, "Meter": 0, "Box": 1, "Cm": 0}
		with (
			mock.patch("pos_next.api.items.frappe.get_cached_doc", return_value=profile),
			mock.patch("pos_next.api.items.frappe.qb", qb),
			mock.patch("pos_next.api.items.frappe.get_all", return_value=[]),
			mock.patch("pos_next.api.items._fetch_uom_prices_map", return_value={}),
			mock.patch(
				"pos_next.api.items._uom_whole_flags", return_value=flags_map
			) as flags,
		):
			result = get_item_variants("TEMPLATE", "POS")

		self.assertEqual(flags.call_count, 1)
		self.assertEqual(set(flags.call_args[0][0]), {"Nos", "Meter", "Box", "Cm"})
		self.assertEqual(result[0]["uom_whole_map"], {"Box": 1, "Nos": 1})
		self.assertEqual(result[1]["uom_whole_map"], {"Cm": 0, "Meter": 0})
		self.assertEqual(result[2]["uom_whole_map"], {"Nos": 1})
