import unittest
from types import SimpleNamespace
from unittest.mock import patch

from pos_next.api import invoices


class AttrDict(dict):
	__getattr__ = dict.get


class TestStoredSaleIdentity(unittest.TestCase):
	def setUp(self):
		self.sale = {
			"pos_profile": "PROFILE-1", "customer": "CUSTOMER-1",
			"posa_pos_opening_shift": "SHIFT-1", "is_return": 0,
			"items": [{"item_code": "A", "uom": "Box", "qty": 2, "rate": 10}],
		}
		self.stored = SimpleNamespace(
			name="SINV-1", docstatus=1, grand_total=21, total=20, net_total=20,
			outstanding_amount=0, paid_amount=21, change_amount=0,
			**{**self.sale, "items": [SimpleNamespace(**self.sale["items"][0])]},
		)
		self.sync_record = AttrDict(
			name="SYNC-1", sales_invoice="SINV-1", status="Synced",
			modified=None, pos_profile="PROFILE-1", customer="CUSTOMER-1",
		)
		self.patcher = patch.object(invoices, "frappe")
		self.frappe = self.patcher.start()
		self.addCleanup(self.patcher.stop)
		self.frappe.db.get_value.return_value = self.sync_record
		self.frappe.db.exists.return_value = True
		self.frappe.get_doc.return_value = self.stored
		self.frappe.has_permission.return_value = True
		self.frappe.throw.side_effect = ValueError("OFFLINE_IDENTITY_CONFLICT")

	def test_send_path_rejects_other_sale_and_accepts_honest_retry(self):
		for change in ({"pos_profile": "PROFILE-2"}, {"customer": "CUSTOMER-2"},
		               {"items": [{"item_code": "B", "uom": "Box", "qty": 2}]},
		               {"items": [{"item_code": "A", "uom": "Box", "qty": 3}]}):
			with self.subTest(change=change), self.assertRaises(ValueError):
				invoices._ensure_offline_uniqueness("OFF-1", {**self.sale, **change})
		result = invoices._ensure_offline_uniqueness("OFF-1", self.sale)
		self.assertEqual(result["invoice_data"]["name"], "SINV-1")

	def test_confirmation_rejects_other_sale_and_id_only(self):
		with patch("pos_next.pos_next.doctype.offline_invoice_sync.offline_invoice_sync.OfflineInvoiceSync.is_synced",
		           return_value={"synced": True, "sales_invoice": "SINV-1", "customer": "CUSTOMER-1", "pos_profile": "PROFILE-1"}):
			for change in ({"pos_profile": "PROFILE-2"}, {"customer": "CUSTOMER-2"},
			               {"items": [{"item_code": "B", "uom": "Box", "qty": 2}]},
			               {"items": [{"item_code": "A", "uom": "Box", "qty": 3}]}):
				with self.subTest(change=change):
					result = invoices.check_offline_invoice_synced("OFF-1", invoice={**self.sale, **change})
					self.assertFalse(result["synced"])
					self.assertNotIn("sales_invoice", result)
			self.assertFalse(invoices.check_offline_invoice_synced("OFF-1")["synced"])
			self.assertTrue(invoices.check_offline_invoice_synced("OFF-1", invoice=self.sale)["synced"])

	def test_honest_retry_allows_server_changed_money_packed_and_serials(self):
		self.sale["items"] = [{"item_code": "KIT", "uom": "Unit", "qty": 1, "rate": 10},
		                      {"item_code": "PHONE", "uom": "Unit", "qty": 1, "serial_no": "SN-1\nSN-2"}]
		self.stored.items = [SimpleNamespace(item_code="PHONE", uom="Unit", qty=1, serial_no="SN-2\nSN-1", rate=99),
		                     SimpleNamespace(item_code="KIT", uom="Unit", qty=1, rate=12)]
		self.stored.packed_items = [SimpleNamespace(item_code="PART", uom="Unit", qty=1)]
		self.stored.customer = "SERVER-CUSTOMER"
		self.sale["customer"] = "LOCAL-CUSTOMER"
		self.sync_record["customer"] = "LOCAL-CUSTOMER"
		self.assertTrue(invoices._ensure_offline_uniqueness("OFF-1", self.sale)["already_synced"])

	def test_identity_checks_shift_return_uom_and_serials(self):
		changes = (
			{"posa_pos_opening_shift": "SHIFT-2"},
			{"is_return": 1},
			{"items": [{"item_code": "A", "uom": "Unit", "qty": 2}]},
			{"items": [{"item_code": "A", "uom": "Box", "qty": 2, "serial_no": "OTHER"}]},
		)
		for change in changes:
			with self.subTest(change=change), self.assertRaises(ValueError):
				invoices._ensure_offline_uniqueness("OFF-1", {**self.sale, **change})

	def test_confirmation_requires_read_permission(self):
		with patch("pos_next.pos_next.doctype.offline_invoice_sync.offline_invoice_sync.OfflineInvoiceSync.is_synced",
		           return_value={"synced": True, "sales_invoice": "SINV-1", "customer": "CUSTOMER-1"}):
			self.frappe.has_permission.return_value = False
			self.assertFalse(invoices.check_offline_invoice_synced("OFF-1", invoice=self.sale)["synced"])

	def test_old_id_only_lookup_then_honest_send_does_not_duplicate(self):
		with patch("pos_next.pos_next.doctype.offline_invoice_sync.offline_invoice_sync.OfflineInvoiceSync.is_synced",
		           return_value={"synced": True, "sales_invoice": "SINV-1", "customer": "CUSTOMER-1"}):
			self.assertEqual(invoices.check_offline_invoice_synced("OFF-1")["reason"], "identity_required")
			self.assertEqual(invoices._ensure_offline_uniqueness("OFF-1", self.sale)["invoice_data"]["name"], "SINV-1")
			self.assertEqual(self.frappe.get_doc.call_count, 1)

	def test_confirmation_rejects_draft_and_profile_without_permission(self):
		with patch("pos_next.pos_next.doctype.offline_invoice_sync.offline_invoice_sync.OfflineInvoiceSync.is_synced",
		           return_value={"synced": True, "sales_invoice": "SINV-1", "customer": "CUSTOMER-1"}):
			self.stored.docstatus = 0
			self.assertFalse(invoices.check_offline_invoice_synced("OFF-1", invoice=self.sale)["synced"])
			self.stored.docstatus = 1
			self.frappe.has_permission.side_effect = lambda doctype, action, name=None: doctype != "POS Profile"
			self.assertFalse(invoices.check_offline_invoice_synced("OFF-1", invoice=self.sale)["synced"])
