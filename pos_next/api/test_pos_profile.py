# Copyright (c) 2026, BrainWise and contributors
# For license information, please see license.txt

import unittest
from unittest.mock import MagicMock, patch

from pos_next.api.pos_profile import _filter_sellable_warehouses, get_warehouses


class TestFilterSellableWarehouses(unittest.TestCase):
	def test_removes_erpnext_system_warehouses_groups_and_disabled(self):
		raw = [
			{"name": "Finished Goods - نور", "warehouse_name": "Finished Goods", "is_group": 0, "disabled": 0},
			{
				"name": "Goods In Transit - نور",
				"warehouse_name": "Goods In Transit",
				"warehouse_type": "Transit",
				"is_group": 0,
				"disabled": 0,
			},
			{"name": "Stores - نور", "warehouse_name": "Stores", "is_group": 0, "disabled": 0},
			{"name": "Work In Progress - نور", "warehouse_name": "Work In Progress", "is_group": 0, "disabled": 0},
			{"name": "All Warehouses - نور", "warehouse_name": "All Warehouses", "is_group": 1, "disabled": 0},
			{"name": "مخزن قديم - نور", "warehouse_name": "مخزن قديم", "is_group": 0, "disabled": 1},
			{"name": "المخزن الرئيسي - نور", "warehouse_name": "المخزن الرئيسي", "is_group": 0, "disabled": 0},
			{"name": "فرع الهرم - المحل - نور", "warehouse_name": "فرع الهرم - المحل", "is_group": 0, "disabled": 0},
			{"name": "فرع فيصل - المحل - نور", "warehouse_name": "فرع فيصل - المحل", "is_group": 0, "disabled": 0},
		]

		result = _filter_sellable_warehouses(raw, company="نور")
		self.assertEqual(
			[w["name"] for w in result],
			[
				"المخزن الرئيسي - نور",
				"فرع الهرم - المحل - نور",
				"فرع فيصل - المحل - نور",
			],
		)

	def test_filters_out_other_company_and_transit_type(self):
		raw = [
			{"name": "شحن - نور", "warehouse_name": "شحن", "warehouse_type": "Transit", "company": "نور"},
			{"name": "فرع آخر - شركة", "warehouse_name": "فرع آخر", "company": "شركة أخرى"},
			{"name": "فرع الهرم - المحل - نور", "warehouse_name": "فرع الهرم - المحل", "company": "نور"},
		]

		result = _filter_sellable_warehouses(raw, company="نور")
		self.assertEqual([w["name"] for w in result], ["فرع الهرم - المحل - نور"])


class TestGetWarehouses(unittest.TestCase):
	@patch("pos_next.api.pos_profile.frappe.get_list")
	@patch("pos_next.api.pos_profile.frappe.db", new_callable=MagicMock)
	def test_leaf_profile_warehouse_keeps_all_company_branches_and_excludes_defaults(self, mock_db, mock_get_list):
		mock_db.get_value.side_effect = [
			MagicMock(company="نور", warehouse="فرع الهرم - المحل - نور", get=lambda k, d=None: "نور" if k == "company" else "فرع الهرم - المحل - نور"),
			0,
		]
		mock_get_list.return_value = [
			{"name": "Stores - نور", "warehouse_name": "Stores", "is_group": 0, "disabled": 0, "company": "نور"},
			{"name": "المخزن الرئيسي - نور", "warehouse_name": "المخزن الرئيسي", "is_group": 0, "disabled": 0, "company": "نور"},
			{"name": "فرع الهرم - المحل - نور", "warehouse_name": "فرع الهرم - المحل", "is_group": 0, "disabled": 0, "company": "نور"},
			{"name": "فرع فيصل - المحل - نور", "warehouse_name": "فرع فيصل - المحل", "is_group": 0, "disabled": 0, "company": "نور"},
		]

		result = get_warehouses("POS الهرم")

		_, kwargs = mock_get_list.call_args
		self.assertEqual(kwargs["filters"]["company"], "نور")
		self.assertEqual(kwargs["filters"]["is_group"], 0)
		self.assertEqual(kwargs["filters"]["disabled"], 0)
		self.assertNotIn("parent_warehouse", kwargs["filters"])
		self.assertEqual(
			[w["name"] for w in result],
			["المخزن الرئيسي - نور", "فرع الهرم - المحل - نور", "فرع فيصل - المحل - نور"],
		)

	@patch("pos_next.api.pos_profile.frappe.get_list")
	@patch("pos_next.api.pos_profile.frappe.db", new_callable=MagicMock)
	def test_expands_group_profile_warehouse_to_descendants(self, mock_db, mock_get_list):
		mock_db.get_value.side_effect = [
			MagicMock(company="نور", warehouse="فروع نور - نور", get=lambda k, d=None: "نور" if k == "company" else "فروع نور - نور"),
			1,
		]
		mock_db.get_descendants.return_value = ["فرع الهرم - المحل - نور", "فرع فيصل - المحل - نور"]
		mock_get_list.return_value = [
			{"name": "فرع الهرم - المحل - نور", "warehouse_name": "فرع الهرم - المحل", "is_group": 0, "disabled": 0, "company": "نور"},
		]

		result = get_warehouses("POS نور")

		_, kwargs = mock_get_list.call_args
		self.assertEqual(
			kwargs["filters"]["name"],
			["in", ["فرع الهرم - المحل - نور", "فرع فيصل - المحل - نور"]],
		)
		self.assertEqual([w["name"] for w in result], ["فرع الهرم - المحل - نور"])
