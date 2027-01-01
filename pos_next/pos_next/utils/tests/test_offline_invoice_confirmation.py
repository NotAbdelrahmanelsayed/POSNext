import unittest
from types import SimpleNamespace
from unittest.mock import patch

from pos_next.api import invoices


class TestOfflineInvoiceConfirmation(unittest.TestCase):
	def setUp(self):
		self.sync_record = {
			"synced": True,
			"sales_invoice": "SINV-1",
			"pos_profile": "PROFILE-1",
			"customer": "CUSTOMER-1",
		}
		self.patches = [
			patch.object(invoices, "frappe"),
			patch(
				"pos_next.pos_next.doctype.offline_invoice_sync.offline_invoice_sync.OfflineInvoiceSync.is_synced",
				return_value=self.sync_record,
			),
		]
		self.frappe = self.patches[0].start()
		self.is_synced = self.patches[1].start()
		self.addCleanup(patch.stopall)
		self.frappe.db.exists.return_value = True
		self.frappe.db.exists.side_effect = lambda doctype, name: doctype == "Sales Invoice"
		self.frappe.get_precision.return_value = 2
		self.frappe.db.get_value.side_effect = lambda doctype, name, fields, **kwargs: SimpleNamespace(**{
			"docstatus": 1,
			"pos_profile": "PROFILE-1",
			"customer": "CUSTOMER-1",
			"grand_total": 25.0,
		})
		self.frappe.has_permission.return_value = True

	def test_matching_sale_is_confirmed(self):
		result = invoices.check_offline_invoice_synced(
			"OFF-1", pos_profile="PROFILE-1", customer="CUSTOMER-1", grand_total=25
		)
		self.assertTrue(result["synced"])

	def test_grand_total_uses_invoice_currency_precision(self):
		result = invoices.check_offline_invoice_synced(
			"OFF-1", pos_profile="PROFILE-1", customer="CUSTOMER-1", grand_total=25.004
		)
		self.assertTrue(result["synced"])
		result = invoices.check_offline_invoice_synced(
			"OFF-1", pos_profile="PROFILE-1", customer="CUSTOMER-1", grand_total=25.01
		)
		self.assertFalse(result["synced"])

	def test_other_profile_is_not_confirmed(self):
		result = invoices.check_offline_invoice_synced(
			"OFF-1", pos_profile="PROFILE-2", customer="CUSTOMER-1", grand_total=25
		)
		self.assertFalse(result["synced"])

	def test_other_customer_is_not_confirmed(self):
		self.frappe.db.exists.side_effect = lambda doctype, name: doctype == "Sales Invoice" or name == "CUSTOMER-2"
		result = invoices.check_offline_invoice_synced(
			"OFF-1", pos_profile="PROFILE-1", customer="CUSTOMER-2", grand_total=25
		)
		self.assertFalse(result["synced"])

	def test_offline_customer_rename_is_confirmed_when_server_mapping_matches(self):
		self.sync_record["customer"] = "LOCAL-CUSTOMER"
		result = invoices.check_offline_invoice_synced(
			"OFF-1", pos_profile="PROFILE-1", customer="LOCAL-CUSTOMER", grand_total=25
		)
		self.assertTrue(result["synced"])

	def test_invoice_read_permission_is_required(self):
		self.frappe.has_permission.return_value = False
		result = invoices.check_offline_invoice_synced("OFF-1")
		self.assertFalse(result["synced"])

	def test_profile_read_permission_is_required(self):
		self.frappe.has_permission.side_effect = lambda doctype, action, name=None: doctype != "POS Profile"
		result = invoices.check_offline_invoice_synced("OFF-1")
		self.assertFalse(result["synced"])

	def test_draft_and_cancelled_invoices_are_not_confirmed(self):
		for status in (0, 2):
			with self.subTest(status=status):
				self.frappe.db.get_value.side_effect = lambda doctype, name, fields, value=status, **kwargs: SimpleNamespace(
					docstatus=value, pos_profile="PROFILE-1", customer="CUSTOMER-1", grand_total=25.0
				)
				result = invoices.check_offline_invoice_synced(
					"OFF-1", pos_profile="PROFILE-1", customer="CUSTOMER-1", grand_total=25
				)
				self.assertFalse(result["synced"])

	def test_legacy_call_form_remains_supported(self):
		result = invoices.check_offline_invoice_synced("OFF-1")
		self.assertTrue(result["synced"])


if __name__ == "__main__":
	unittest.main()
