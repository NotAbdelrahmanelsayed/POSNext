import json
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from pos_next.api import invoices
from pos_next.api.offline_identity import _number, identity_hash, sale_facts, verify_offline_identity


class AttrDict(dict):
	__getattr__ = dict.get


class TestOfflineIdentity(unittest.TestCase):
	def setUp(self):
		self.sale = {
			"pos_profile": "PROFILE-1", "customer": "CUSTOMER-1",
			"posa_pos_opening_shift": "SHIFT-1", "is_return": 0,
			"items": [{"item_code": "A", "uom": "Box", "qty": 2, "rate": 10}],
			"payments": [{"mode_of_payment": "Cash", "amount": 20}], "grand_total": 20,
		}
		self.nonce = "12345678-1234-4123-8123-123456789abc"
		self.text = json.dumps([1, sale_facts(self.sale), self.nonce], ensure_ascii=False, separators=(",", ":"))
		self.offline_id = f"{self.nonce}-{identity_hash(self.text)}"
		self.stored = SimpleNamespace(
			name="SINV-1", docstatus=1, grand_total=21, total=20, net_total=20,
			outstanding_amount=0, paid_amount=21, change_amount=0, pos_profile="PROFILE-1",
		)
		self.sync_record = AttrDict(name="SYNC-1", sales_invoice="SINV-1", status="Synced", modified=None)
		self.patcher = patch.object(invoices, "frappe")
		self.frappe = self.patcher.start()
		self.addCleanup(self.patcher.stop)
		self.frappe.db.get_value.return_value = self.sync_record
		self.frappe.db.exists.return_value = True
		self.frappe.get_doc.return_value = self.stored
		self.frappe.has_permission.return_value = True
		self.frappe.throw.side_effect = ValueError("OFFLINE_IDENTITY_CONFLICT")

	def check(self, sale=None):
		return invoices.check_offline_invoice_synced(self.offline_id, invoice=sale or self.sale, identity_text=self.text)

	def send(self, sale=None):
		return invoices._ensure_offline_uniqueness(self.offline_id, sale or self.sale, identity_text=self.text)

	def test_changed_facts_rejected_on_both_paths(self):
		for change in (
			{"grand_total": 21}, {"payments": [{"mode_of_payment": "Card", "amount": 20}]},
			{"payments": [{"mode_of_payment": "Cash", "amount": 21}]},
			{"items": [{"item_code": "A", "uom": "Box", "qty": 3, "rate": 10}]},
			{"items": [{"item_code": "B", "uom": "Box", "qty": 2, "rate": 10}]},
			{"customer": "OTHER"}, {"pos_profile": "OTHER"},
			{"posa_pos_opening_shift": "OTHER"}, {"is_return": 1},
			{"items": [{**self.sale["items"][0], "serial_no": "SN-2"}]},
		):
			with self.subTest(change=change):
				changed = {**self.sale, **change}
				with self.assertRaises(ValueError):
					self.send(changed)
				self.assertEqual(self.check(changed)["reason"], "identity_conflict")
		self.frappe.db.get_value.assert_not_called()

	def test_hash_mismatch_and_missing_text_rejected_before_lookup(self):
		with self.assertRaises(ValueError):
			invoices._ensure_offline_uniqueness(f"{self.nonce}-00000000000000000000", self.sale, identity_text=self.text)
		with self.assertRaises(ValueError):
			invoices._ensure_offline_uniqueness(self.offline_id, self.sale)
		self.assertEqual(invoices.check_offline_invoice_synced(self.offline_id)["reason"], "identity_conflict")
		self.frappe.db.get_value.assert_not_called()

	def test_honest_retry_ignores_server_transformations(self):
		for changed in (
			{"grand_total": 99}, {"customer": "RENAMED"},
			{"items": ["gift line"]}, {"items": ["merged line"]},
			{"rate": 100}, {"rounded_total": 19.99},
			{"serial_no": "SERVER-SN"}, {"packed_items": ["part"]},
			{"posa_pos_opening_shift": "CLOSED"},
		):
			with self.subTest(changed=changed):
				for key, value in changed.items():
					setattr(self.stored, key, value)
				self.assertEqual(self.send()["invoice_data"]["name"], "SINV-1")
				with patch("pos_next.pos_next.doctype.offline_invoice_sync.offline_invoice_sync.OfflineInvoiceSync.is_synced",
				           return_value={"synced": True, "sales_invoice": "SINV-1"}):
					self.assertTrue(self.check()["synced"])

	def test_legacy_id_only_returns_first_invoice(self):
		legacy = "pos_offline_12345678-1234-4123-8123-123456789abc"
		self.assertEqual(invoices._ensure_offline_uniqueness(legacy, self.sale)["invoice_data"]["name"], "SINV-1")
		with patch("pos_next.pos_next.doctype.offline_invoice_sync.offline_invoice_sync.OfflineInvoiceSync.is_synced",
		           return_value={"synced": True, "sales_invoice": "SINV-1"}):
			self.assertTrue(invoices.check_offline_invoice_synced(legacy)["synced"])

	def test_serial_and_packed_sale_retry_uses_original_request(self):
		self.sale["items"] = [
			{"item_code": "KIT", "uom": "Unit", "qty": 1, "rate": 10},
			{"item_code": "PHONE", "uom": "Unit", "qty": 1, "rate": 10,
			 "serial_no": "SN-1\nSN-2"},
		]
		self.text = json.dumps([1, sale_facts(self.sale), self.nonce], ensure_ascii=False, separators=(",", ":"))
		self.offline_id = f"{self.nonce}-{identity_hash(self.text)}"
		self.stored.items = [
			SimpleNamespace(item_code="PHONE", qty=1, rate=12, serial_no="SN-2\nSN-1"),
			SimpleNamespace(item_code="KIT", qty=1, rate=9),
		]
		self.stored.packed_items = [SimpleNamespace(item_code="KIT-PART", qty=2)]
		self.assertEqual(self.send()["invoice_data"]["name"], "SINV-1")

	def test_permission_and_submitted_checks(self):
		with patch("pos_next.pos_next.doctype.offline_invoice_sync.offline_invoice_sync.OfflineInvoiceSync.is_synced",
		           return_value={"synced": True, "sales_invoice": "SINV-1"}):
			self.frappe.has_permission.return_value = False
			self.assertEqual(self.check()["reason"], "access_denied")
			with self.assertRaises(ValueError):
				self.send()
			self.frappe.has_permission.return_value = True
			self.stored.docstatus = 0
			self.assertEqual(self.check()["reason"], "not_submitted")

	def test_pending_old_id_cannot_be_confirmed_absent(self):
		with patch("pos_next.pos_next.doctype.offline_invoice_sync.offline_invoice_sync.OfflineInvoiceSync.is_synced",
		           return_value={"synced": False, "status": "Pending"}):
			self.assertEqual(self.check()["reason"], "not_confirmed")

	def test_shared_arabic_fraction_fixture(self):
		fixture = json.loads(Path(__file__).with_name("offline_identity_fixture.json").read_text())
		for case in fixture["numbers"]:
			with self.subTest(value=case["value"]):
				self.assertEqual(_number(case["value"]), case["text"])
		self.assertEqual(sale_facts(fixture["sale"]), json.loads(fixture["text"])[1])
		self.assertEqual(fixture["offline_id"], f'{fixture["nonce"]}-{identity_hash(fixture["text"])}')
		verify_offline_identity(fixture["offline_id"], fixture["text"], fixture["sale"])
