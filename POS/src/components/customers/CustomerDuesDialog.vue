<template>
	<!-- Full Page Overlay -->
	<Transition name="fade">
		<div
			v-if="show"
			class="fixed inset-0 bg-black bg-opacity-50 z-[300]"
			@click.self="handleClose"
		>
			<div class="fixed inset-0 flex items-center justify-center p-2 sm:p-4">
				<div class="w-full h-full max-w-full sm:max-w-[95vw] max-h-[95vh] bg-white rounded-lg shadow-2xl overflow-hidden flex flex-col">

					<!-- Header -->
					<div class="flex items-center justify-between gap-2 px-3 sm:px-6 py-3 sm:py-4 border-b bg-white flex-shrink-0">
						<div class="flex items-center gap-2 sm:gap-3 min-w-0">
							<div class="hidden sm:block p-2 bg-gray-100 rounded-lg flex-shrink-0">
								<svg class="w-6 h-6 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"/>
								</svg>
							</div>
							<div class="min-w-0">
								<h2 class="text-lg sm:text-xl font-bold text-gray-900 truncate">{{ __('Customer Account') }}</h2>
								<p class="text-xs sm:text-sm text-gray-600 mt-0.5 truncate">
									{{ customerName || customer }}
								</p>
							</div>
						</div>
						<div class="flex items-center gap-1 sm:gap-2 flex-shrink-0">
							<button
								type="button"
								@click="downloadStatementPdf"
								:disabled="statementItems.length === 0"
								class="min-w-[44px] min-h-[44px] flex items-center justify-center p-2 text-gray-500 hover:bg-gray-100 active:bg-gray-200 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
								:title="__('Download PDF')"
							>
								<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/>
								</svg>
							</button>
							<button
								type="button"
								@click="shareViaWhatsApp"
								:disabled="statementItems.length === 0 || !!sharingCustomer || isOffline()"
								class="hidden sm:flex min-w-[44px] min-h-[44px] items-center justify-center p-2 text-gray-500 hover:bg-gray-100 active:bg-gray-200 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
								:title="__('Send via WhatsApp')"
							>
								<LoadingIndicator v-if="sharingCustomer" class="w-5 h-5"/>
								<svg v-else class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
									<path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
									<path d="M12.001 2C6.478 2 2 6.477 2 12c0 1.876.512 3.633 1.404 5.14L2 22l4.995-1.378A9.955 9.955 0 0012.001 22C17.523 22 22 17.523 22 12S17.523 2 12.001 2zm0 18.09a8.05 8.05 0 01-4.29-1.238l-.307-.183-3.076.849.83-3.023-.2-.311A8.05 8.05 0 013.91 12c0-4.462 3.63-8.091 8.091-8.091 4.462 0 8.091 3.63 8.091 8.091 0 4.462-3.629 8.09-8.091 8.09z"/>
								</svg>
							</button>
							<button
								type="button"
								@click="downloadStatementImageToDevice"
								:disabled="statementItems.length === 0 || !!downloadingCustomer || isOffline()"
								class="hidden sm:flex min-w-[44px] min-h-[44px] items-center justify-center p-2 text-gray-500 hover:bg-gray-100 active:bg-gray-200 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
								:title="__('Download Image')"
							>
								<LoadingIndicator v-if="downloadingCustomer" class="w-5 h-5"/>
								<svg v-else class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3"/>
								</svg>
							</button>
							<button
								type="button"
								@click="copyStatementImageToClipboard"
								:disabled="statementItems.length === 0 || !!copyingCustomer || isOffline()"
								class="hidden sm:flex min-w-[44px] min-h-[44px] items-center justify-center p-2 text-gray-500 hover:bg-gray-100 active:bg-gray-200 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
								:title="__('Copy Image')"
							>
								<LoadingIndicator v-if="copyingCustomer" class="w-5 h-5"/>
								<svg v-else class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 8h11a2 2 0 012 2v9a2 2 0 01-2 2h-9a2 2 0 01-2-2V8z"/>
									<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 8V5a2 2 0 00-2-2H5a2 2 0 00-2 2v9a2 2 0 002 2h3"/>
								</svg>
							</button>
							<button
								type="button"
								@click="loadStatement"
								:disabled="loading"
								class="min-w-[44px] min-h-[44px] flex items-center justify-center p-2 text-gray-500 hover:bg-gray-100 active:bg-gray-200 rounded-lg transition-colors"
								:title="__('Refresh')"
							>
								<svg class="w-5 h-5" :class="{ 'animate-spin': loading }" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
								</svg>
							</button>
							<button
								type="button"
								@click="handleClose"
								class="min-w-[44px] min-h-[44px] flex items-center justify-center p-2 text-gray-500 hover:bg-gray-100 active:bg-gray-200 rounded-lg transition-colors"
								:title="__('Close')"
							>
								<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
								</svg>
							</button>
						</div>
					</div>
					<div class="sm:hidden grid grid-cols-2 gap-2 px-3 py-2 border-b bg-gray-50 flex-shrink-0">
						<button type="button" @click="copyStatementImageToClipboard" :disabled="statementItems.length === 0 || !!copyingCustomer || isOffline()" class="min-w-0 min-h-[44px] flex items-center justify-center gap-2 px-2 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed">
							<LoadingIndicator v-if="copyingCustomer" class="w-4 h-4"/>
							<svg v-else class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 8h11a2 2 0 012 2v9a2 2 0 01-2 2h-9a2 2 0 01-2-2V8z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 8V5a2 2 0 00-2-2H5a2 2 0 00-2 2v9a2 2 0 002 2h3"/></svg>
							<span class="truncate">{{ __('Copy Image') }}</span>
						</button>
						<button type="button" @click="shareViaWhatsApp" :disabled="statementItems.length === 0 || !!sharingCustomer || isOffline()" class="min-w-0 min-h-[44px] flex items-center justify-center gap-2 px-2 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed">
							<LoadingIndicator v-if="sharingCustomer" class="w-4 h-4"/>
							<svg v-else class="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12.001 2C6.478 2 2 6.477 2 12c0 1.876.512 3.633 1.404 5.14L2 22l4.995-1.378A9.955 9.955 0 0012.001 22C17.523 22 22 17.523 22 12S17.523 2 12.001 2zm0 18.09a8.05 8.05 0 01-4.29-1.238l-.307-.183-3.076.849.83-3.023-.2-.311A8.05 8.05 0 013.91 12c0-4.462 3.63-8.091 8.091-8.091 4.462 0 8.091 3.63 8.091 8.091 0 4.462-3.629 8.09-8.091 8.09z"/></svg>
							<span class="truncate">{{ __('Send via WhatsApp') }}</span>
						</button>
					</div>

					<!-- Offline banner -->
					<div v-if="isOffline()" class="px-4 sm:px-6 py-2 bg-yellow-50 border-b border-yellow-200 flex items-center gap-2 text-sm text-yellow-800 flex-shrink-0">
						<svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
						</svg>
						{{ __('You are offline. Payments are disabled.') }}
					</div>

					<!-- Body -->
					<div class="flex-1 overflow-y-auto overflow-x-hidden">

						<!-- Skeleton -->
						<div v-if="loading" class="p-6 space-y-4">
							<div class="grid grid-cols-3 gap-4">
								<div v-for="i in 3" :key="i" class="bg-gray-100 rounded-xl h-20 animate-pulse"/>
							</div>
							<div class="space-y-3 mt-6">
								<div v-for="i in 4" :key="i" class="bg-gray-100 rounded-xl h-16 animate-pulse"/>
							</div>
						</div>

						<!-- Content -->
						<div v-else-if="statement" class="p-4 sm:p-6 space-y-4 sm:space-y-6">

							<!-- Tab switcher -->
							<div class="flex p-1 bg-gray-200 rounded-lg">
								<button
									type="button"
									@click="activeTab = 'statement'"
									class="flex-1 min-h-[44px] sm:min-h-0 px-4 py-2 text-sm font-semibold rounded-md transition-colors"
									:class="activeTab === 'statement' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'"
								>
									{{ __('Statement') }}
								</button>
								<button
									type="button"
									@click="activeTab = 'items'"
									class="flex-1 min-h-[44px] sm:min-h-0 px-4 py-2 text-sm font-semibold rounded-md transition-colors"
									:class="activeTab === 'items' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'"
								>
									{{ __('Items on Credit') }}
								</button>
							</div>

							<!-- Statement panel -->
							<div v-if="activeTab === 'statement'" class="space-y-6">

							<!-- Summary strip -->
							<div class="grid grid-cols-2 gap-4 lg:grid-cols-5">
								<!-- Total (due invoices only) -->
								<div class="bg-gray-50 border border-gray-200 rounded-xl p-4 text-center">
									<div class="text-xs font-medium text-gray-500 mb-1">{{ __('Total') }}</div>
									<div class="text-lg font-bold text-gray-700 tabular-nums">{{ formatCurrency(dueInvoicedTotal) }}</div>
									<div class="text-xs text-gray-500 mt-0.5">{{ __('{0} unpaid invoice(s)', [statement.summary.due_count]) }}</div>
								</div>
								<div
									v-if="statement.summary.total_paid > 0.01"
									class="bg-green-50 border border-green-200 rounded-xl p-4 text-center"
								>
									<div class="text-xs font-medium text-green-600 mb-1">{{ __('Paid') }}</div>
									<div class="text-lg font-bold text-green-700 tabular-nums">{{ formatCurrency(statement.summary.total_paid) }}</div>
								</div>
								<div
									v-if="statement.summary.total_returned > 0.01"
									class="bg-blue-50 border border-blue-200 rounded-xl p-4 text-center"
								>
									<div class="text-xs font-medium text-blue-600 mb-1">{{ __('Returned') }}</div>
									<div class="text-lg font-bold text-blue-700 tabular-nums">{{ formatCurrency(statement.summary.total_returned) }}</div>
								</div>
								<div
									v-if="statement.summary.total_loans > 0.01"
									class="bg-teal-50 border border-teal-200 rounded-xl p-4 text-center"
								>
									<div class="text-xs font-medium text-teal-600 mb-1">{{ __('Cash Loans') }}</div>
									<div class="text-lg font-bold text-teal-700 tabular-nums">{{ formatCurrency(statement.summary.total_loans) }}</div>
								</div>
								<!-- Remaining (dominant) — invoices + cash loans -->
								<div
									class="rounded-xl p-4 text-center border-2"
									:class="statement.summary.total_due > 0
										? 'bg-orange-50 border-orange-300'
										: 'bg-green-50 border-green-300'"
								>
									<div class="text-xs font-medium mb-1" :class="statement.summary.total_due > 0 ? 'text-orange-600' : 'text-green-600'">
										{{ __('Remaining') }}
									</div>
									<div class="text-2xl font-bold tabular-nums" :class="statement.summary.total_due > 0 ? 'text-orange-700' : 'text-green-700'">
										{{ formatCurrency(statement.summary.total_due) }}
									</div>
									<div class="text-xs mt-0.5" :class="statement.summary.total_due > 0 ? 'text-orange-500' : 'text-green-500'">
										{{ statement.summary.total_due > 0 ? __('Still owed') : __('All settled') }}
									</div>
								</div>
							</div>


							<!-- Empty / all settled -->
							<div
								v-if="statement.summary.total_due === 0 && statement.due_invoices.length === 0"
								class="text-center py-10"
							>
								<div class="text-5xl mb-3">✓</div>
								<p class="text-lg font-semibold text-green-700">{{ __('All Settled') }}</p>
								<p class="text-sm text-gray-500 mt-1">{{ __('This customer has no outstanding balance.') }}</p>
								<p v-if="statement.summary.total_credit > 0" class="text-sm text-green-600 mt-1 font-medium tabular-nums">
									{{ __('Credit available: {0}', [formatCurrency(statement.summary.total_credit)]) }}
								</p>
							</div>

							<!-- Cash Loans — rendered distinctly from invoices; not a Sales Invoice -->
							<div
								v-if="(statement.loans || []).length > 0"
								class="bg-teal-50 border border-teal-200 rounded-xl overflow-hidden"
							>
								<div class="px-4 py-2.5 border-b border-teal-200 text-sm font-semibold text-teal-800">
									{{ __('Cash Loans') }}
								</div>
								<div class="divide-y divide-teal-100">
									<div
										v-for="loan in statement.loans"
										:key="loan.name"
										class="flex items-center justify-between px-4 py-2.5 text-sm"
									>
										<div class="text-teal-900">
											<span class="font-medium">{{ loan.name }}</span>
											<span class="text-teal-600 text-xs ms-2">{{ loan.posting_date }}</span>
											<span v-if="loan.remarks" class="text-teal-500 text-xs block">{{ loan.remarks }}</span>
										</div>
										<div class="font-semibold text-teal-800 tabular-nums">
											{{ formatCurrency(loan.outstanding) }}
										</div>
									</div>
								</div>
							</div>

							<!-- Filter chips + sort + expand/collapse -->
							<div v-if="allInvoices.length > 0" class="flex flex-wrap items-center justify-between gap-2">
								<div class="flex flex-wrap gap-2">
									<button
										v-for="chip in filterChips"
										:key="chip.value"
										type="button"
										@click="activeFilter = chip.value"
										class="min-h-[44px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold rounded-full border transition-colors"
										:class="activeFilter === chip.value
											? 'bg-orange-500 text-white border-orange-500'
											: 'bg-white text-gray-600 border-gray-300 hover:border-orange-300 hover:text-orange-600'"
									>
										{{ chip.label }}
									</button>
								</div>
								<div class="flex items-center gap-2">
									<select
										v-model="sortOrder"
										class="min-h-[44px] sm:min-h-0 text-xs font-medium border border-gray-300 rounded-lg px-2 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-400"
									>
										<option v-for="opt in sortOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
									</select>
									<button
										type="button"
										@click="expandAll"
										class="min-h-[44px] sm:min-h-0 text-xs font-semibold text-gray-500 hover:text-orange-600 transition-colors px-2"
									>
										{{ __('Expand all') }}
									</button>
									<span class="text-gray-300">·</span>
									<button
										type="button"
										@click="collapseAll"
										class="min-h-[44px] sm:min-h-0 text-xs font-semibold text-gray-500 hover:text-orange-600 transition-colors px-2"
									>
										{{ __('Collapse all') }}
									</button>
								</div>
							</div>

							<!-- Invoice list -->
							<div v-if="filteredInvoices.length > 0" class="space-y-3">
								<div
									v-for="invoice in filteredInvoices"
									:key="invoice.name"
									class="bg-white border rounded-xl overflow-hidden shadow-sm"
									:class="getInvoiceBorderClass(invoice)"
								>
									<!-- Invoice row -->
									<div
										class="p-4 cursor-pointer hover:bg-gray-50 transition-colors"
										@click="toggleInvoice(invoice.name)"
									>
										<div class="flex items-start justify-between gap-4">
											<div class="flex-1 min-w-0">
												<div class="flex items-center gap-2 flex-wrap">
													<span class="text-sm text-gray-600">{{ formatDate(invoice.posting_date) }}</span>
													<span
														class="px-2 py-0.5 text-xs font-semibold rounded-full"
														:class="getStatusBadgeClass(invoice)"
													>{{ __(invoice.is_return ? 'Return' : invoice.status) }}</span>
													<span
														v-if="daysOverdue(invoice) > 0"
														class="px-2 py-0.5 text-xs font-semibold rounded-full bg-red-100 text-red-700"
													>{{ __('{0}d overdue', [daysOverdue(invoice)]) }}</span>
												</div>
												<div class="flex items-center gap-2 mt-1 text-xs text-gray-500 flex-wrap">
													<span class="font-medium">{{ shortInvoiceNo(invoice.name) }}</span>
													<span v-if="invoice.return_against">{{ __('vs {0}', [shortInvoiceNo(invoice.return_against)]) }}</span>
												</div>
											</div>
											<div class="text-end flex-shrink-0">
												<div
													class="text-base font-bold tabular-nums"
													:class="invoice.is_return ? 'text-red-600' : (invoice.outstanding_amount > 0 ? 'text-orange-600' : 'text-gray-900')"
												>
													{{ invoice.is_return ? '-' : '' }}{{ formatCurrency(Math.abs(invoice.is_return ? invoice.grand_total : (invoice.outstanding_amount || invoice.grand_total))) }}
												</div>
												<div v-if="!invoice.is_return" class="text-xs text-gray-500 mt-0.5 tabular-nums">
													{{ __('of {0}', [formatCurrency(invoice.grand_total)]) }}
												</div>
												<!-- Progress bar -->
												<div v-if="!invoice.is_return && invoice.grand_total > 0" class="w-24 h-1 bg-gray-200 rounded-full mt-1.5 ms-auto">
													<div
														class="h-full rounded-full transition-all"
														:class="invoice.outstanding_amount > 0 ? 'bg-orange-400' : 'bg-green-500'"
														:style="{ width: Math.round(Math.max(0, 1 - invoice.outstanding_amount / invoice.grand_total) * 100) + '%' }"
													/>
												</div>
											</div>
											<svg
												class="w-4 h-4 text-gray-400 flex-shrink-0 transition-transform mt-1"
												:class="expandedInvoices.has(invoice.name) ? 'rotate-180' : ''"
												fill="none" stroke="currentColor" viewBox="0 0 24 24"
											>
												<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/>
											</svg>
										</div>
									</div>

									<!-- Expanded detail -->
									<div v-if="expandedInvoices.has(invoice.name)" class="expand-detail border-t bg-gray-50 px-4 py-3 space-y-3">

										<!-- Items table -->
										<div v-if="invoice.items && invoice.items.length">
											<div class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">{{ __('Items') }}</div>
											<table class="w-full text-xs">
												<thead>
													<tr class="text-gray-500">
														<th class="text-start pb-1 font-medium">{{ __('Item') }}</th>
														<th class="text-end pb-1 font-medium">{{ __('Qty') }}</th>
														<th class="text-end pb-1 font-medium">{{ __('Rate') }}</th>
														<th class="text-end pb-1 font-medium">{{ __('Amount') }}</th>
													</tr>
												</thead>
												<tbody class="divide-y divide-gray-100">
													<tr v-for="item in invoice.items" :key="item.item_code" class="text-gray-700">
														<td class="py-1 pe-2 truncate max-w-[140px]" :title="item.item_name">{{ item.item_name }}</td>
														<td class="py-1 text-end">{{ item.qty }} {{ item.uom }}</td>
														<td class="py-1 text-end tabular-nums">{{ formatCurrency(item.rate) }}</td>
														<td class="py-1 text-end font-medium tabular-nums">{{ formatCurrency(item.amount) }}</td>
													</tr>
												</tbody>
											</table>
										</div>

										<!-- Payment history chips -->
										<div v-if="invoice.payments && invoice.payments.length">
											<div class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">{{ __('Payment History') }}</div>
											<div class="flex flex-wrap gap-2">
												<div
													v-for="(payment, idx) in invoice.payments"
													:key="idx"
													class="flex items-center gap-1.5 px-2.5 py-1 bg-green-100 text-green-800 rounded-full text-xs font-medium"
												>
													<svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
														<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/>
													</svg>
													<span class="tabular-nums">{{ formatCurrency(payment.amount) }}</span> · {{ payment.mode_of_payment || payment.payment_type }}
												</div>
											</div>
										</div>

										<!-- Row actions -->
										<div class="flex flex-wrap items-center gap-2 pt-1">
											<button
												v-if="!invoice.is_return && invoice.outstanding_amount > 0"
												type="button"
												@click.stop="openSingleInvoicePayment(invoice)"
												:disabled="isOffline()"
												class="min-h-[44px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
											>
												<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
													<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"/>
												</svg>
												{{ __('Pay') }}
											</button>
											<button
												v-if="canCreateReturn(invoice)"
												type="button"
												@click.stop="openReturnModal(invoice)"
												:disabled="isOffline()"
												class="min-h-[44px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold bg-orange-100 text-orange-700 rounded-lg hover:bg-orange-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
												:title="__('Create Return')"
											>
												<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
													<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6"/>
												</svg>
												{{ __('Return') }}
											</button>
											<button
												type="button"
												@click.stop="$emit('print-invoice', invoice)"
												class="min-h-[44px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors flex items-center gap-1"
											>
												<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
													<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/>
												</svg>
												{{ __('Print') }}
											</button>
											<button
												type="button"
												@click.stop="copyInvoiceAsImage(invoice)"
												:disabled="isOffline() || copyingInvoice === invoice.name"
												class="min-h-[44px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
												:title="__('Copy as Image')"
											>
												<svg v-if="copyingInvoice === invoice.name" class="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
													<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
													<path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"/>
												</svg>
												<svg v-else class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
													<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>
												</svg>
												{{ __('Copy Image') }}
											</button>
										</div>
									</div>
								</div>
							</div>

							<!-- No results for filter -->
							<div v-else-if="allInvoices.length > 0" class="text-center py-8 text-gray-500 text-sm">
								{{ __('No invoices match the selected filter.') }}
							</div>
							</div>

							<!-- Items on Credit panel -->
							<div v-else-if="activeTab === 'items'" class="space-y-4">

								<!-- Summary strip -->
								<div class="grid grid-cols-3 gap-4">
									<div class="bg-orange-50 border-2 border-orange-300 rounded-xl p-4 text-center">
										<div class="text-xs font-medium text-orange-600 mb-1">{{ __('Total owed') }}</div>
										<div class="text-lg font-bold text-orange-700 tabular-nums">{{ formatCurrency(creditItemsTotalAmount) }}</div>
									</div>
									<div class="bg-gray-50 border border-gray-200 rounded-xl p-4 text-center">
										<div class="text-xs font-medium text-gray-500 mb-1">{{ __('Items') }}</div>
										<div class="text-lg font-bold text-gray-700 tabular-nums">{{ creditItems.length }}</div>
									</div>
									<div class="bg-gray-50 border border-gray-200 rounded-xl p-4 text-center">
										<div class="text-xs font-medium text-gray-500 mb-1">{{ __('Invoices') }}</div>
										<div class="text-lg font-bold text-gray-700 tabular-nums">{{ creditItemsInvoiceCount }}</div>
									</div>
								</div>
								<p class="text-xs text-gray-500">
									{{ __('Items on invoices that still have a balance — not weighted by what has already been paid.') }}
								</p>

								<!-- Filter + sort -->
								<div v-if="creditItems.length > 0" class="flex flex-wrap items-center gap-2">
									<input
										v-model="itemFilterText"
										type="text"
										:placeholder="__('Filter items…')"
										class="flex-1 min-w-[160px] text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-orange-400"
									/>
									<select
										v-model="itemSortOrder"
										class="text-xs font-medium border border-gray-300 rounded-lg px-2 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-400"
									>
										<option value="amount">{{ __('Sort: Amount') }}</option>
										<option value="qty">{{ __('Sort: Qty') }}</option>
									</select>
								</div>

								<!-- Items table -->
								<div v-if="filteredSortedCreditItems.length > 0" class="bg-white border border-gray-200 rounded-xl overflow-hidden">
									<div class="max-h-[420px] overflow-y-auto overflow-x-auto">
										<table class="w-full text-sm">
											<thead class="sticky top-0 z-10">
												<tr class="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
													<th class="text-start px-4 py-2.5 font-medium">{{ __('Item') }}</th>
													<th class="text-end px-4 py-2.5 font-medium">{{ __('Qty') }}</th>
													<th class="text-end px-4 py-2.5 font-medium">{{ __('Invoices') }}</th>
													<th class="text-end px-4 py-2.5 font-medium">{{ __('Amount') }}</th>
													<th class="px-4 py-2.5 font-medium w-32">{{ __('Share') }}</th>
												</tr>
											</thead>
											<tbody class="divide-y divide-gray-100">
												<template v-for="item in filteredSortedCreditItems" :key="item.item_code">
													<tr
														class="text-gray-700 hover:bg-gray-50 cursor-pointer transition-colors"
														@click="toggleCreditItem(item.item_code)"
													>
														<td class="px-4 py-2.5 max-w-[220px]">
															<div class="truncate font-medium text-gray-900" :title="item.item_name">{{ item.item_name }}</div>
															<div class="text-xs text-gray-500 truncate">{{ item.item_code }}</div>
														</td>
													<td class="px-4 py-2.5 text-end whitespace-nowrap tabular-nums"><bdi dir="ltr">{{ formatStatementQuantity(item.total_qty) }}</bdi><template v-if="item.uom"> <bdi dir="auto">{{ item.uom }}</bdi></template></td>
														<td class="px-4 py-2.5 text-end whitespace-nowrap tabular-nums">{{ item.invoices.length }}</td>
														<td class="px-4 py-2.5 text-end font-semibold whitespace-nowrap tabular-nums">{{ formatCurrency(item.total_amount) }}</td>
														<td class="px-4 py-2.5">
															<div class="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
																<div class="h-full bg-orange-400 rounded-full" :style="{ width: shareOfDebtPct(item) + '%' }"/>
															</div>
														</td>
													</tr>
													<tr v-if="expandedCreditItems.has(item.item_code)" class="expand-detail">
														<td colspan="5" class="bg-gray-50 px-4 py-3">
															<div class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">{{ __('On these invoices') }}</div>
															<div class="flex flex-wrap gap-2">
																<span
																	v-for="inv in item.invoices"
																	:key="inv.invoice"
																	class="px-2.5 py-1 bg-white border border-gray-200 rounded-full text-xs font-medium text-gray-700"
																>
																	{{ shortInvoiceNo(inv.invoice) }} · {{ inv.qty }} {{ item.uom }} · <span class="tabular-nums">{{ formatCurrency(inv.amount) }}</span>
																</span>
															</div>
														</td>
													</tr>
												</template>
											</tbody>
											<tfoot>
												<tr class="border-t-2 border-gray-200 font-bold text-gray-900">
													<td class="px-4 py-2.5">{{ __('Total') }}</td>
													<td class="px-4 py-2.5 text-end tabular-nums">{{ creditItemsTotalQty }}</td>
													<td class="px-4 py-2.5"></td>
													<td class="px-4 py-2.5 text-end tabular-nums">{{ formatCurrency(creditItemsTotalAmount) }}</td>
													<td class="px-4 py-2.5"></td>
												</tr>
											</tfoot>
										</table>
									</div>
								</div>

								<!-- No results for item filter -->
								<div v-else-if="creditItems.length > 0" class="text-center py-8 text-gray-500 text-sm">
									{{ __('No items match your filter.') }}
								</div>

								<!-- Empty state -->
								<div v-else class="text-center py-10">
									<svg class="w-10 h-10 text-gray-300 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
										<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M5 13l4 4L19 7"/>
									</svg>
									<p class="text-sm font-medium text-gray-600">{{ __('No unpaid items.') }}</p>
									<p class="text-sm text-gray-500 mt-1">{{ __('Everything this customer took has been paid for.') }}</p>
								</div>
							</div>
						</div>

						<!-- Error state -->
						<div v-else class="flex flex-col items-center justify-center py-16 text-gray-500 gap-3">
							<svg class="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
								<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
							</svg>
							<p>{{ __('Failed to load account statement. Try refreshing.') }}</p>
							<button type="button" @click="loadStatement" class="text-orange-600 text-sm font-semibold hover:underline">
								{{ __('Retry') }}
							</button>
						</div>
					</div>

					<!-- Sticky action footer -->
					<div
						v-if="statement && activeTab === 'statement' && statement.summary.total_due > 0"
						class="flex justify-end px-4 sm:px-6 py-3 border-t bg-white flex-shrink-0"
					>
						<button
							type="button"
							@click="openLumpSumPayment"
							:disabled="isOffline() || payingLump"
							class="w-full sm:w-auto justify-center min-h-[44px] px-6 py-2.5 bg-orange-500 text-white rounded-lg hover:bg-orange-600 active:bg-orange-700 transition-colors font-semibold text-sm flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
						>
							<LoadingIndicator v-if="payingLump" class="w-4 h-4"/>
							<svg v-else class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
								<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"/>
							</svg>
							{{ __('Pay Due ({0})', [formatCurrency(statement.summary.total_due)]) }}
						</button>
					</div>
				</div>
			</div>
		</div>
	</Transition>

	<!-- Lump-sum PaymentDialog -->
	<PaymentDialog
		v-model="showLumpSumPayment"
		:grand-total="statement?.summary.total_due || 0"
		:subtotal="statement?.summary.total_due || 0"
		:customer="customerName || customer"
		:pos-profile="posProfile"
		:currency="currency"
		:is-offline="false"
		:allow-partial-payment="true"
		:debt-collection="true"
		:title-suffix="lumpSumTitleSuffix"
		@payment-completed="handleLumpSumCompleted"
	/>

	<!-- Single-invoice PaymentDialog -->
	<PaymentDialog
		v-model="showSinglePayment"
		:grand-total="selectedSingleInvoice?.outstanding_amount || 0"
		:subtotal="selectedSingleInvoice?.grand_total || 0"
		:items="selectedSingleInvoice?.items || []"
		:customer="customerName || customer"
		:pos-profile="posProfile"
		:currency="currency"
		:is-offline="false"
		:allow-partial-payment="true"
		:debt-collection="true"
		:title-suffix="selectedSingleInvoice ? shortInvoiceNo(selectedSingleInvoice.name) : ''"
		@payment-completed="handleSinglePaymentCompleted"
	/>

	<!-- Return Invoice Dialog -->
	<ReturnInvoiceDialog
		v-model="showReturnDialog"
		:pos-profile="posProfile"
		:pos-opening-shift="currentShift?.name"
		:currency="currency"
		:preselected-invoice="selectedInvoiceForReturn"
		@return-created="handleReturnCreated"
	/>
</template>

<script setup>
import PaymentDialog from "@/components/sale/PaymentDialog.vue"
import ReturnInvoiceDialog from "@/components/sale/ReturnInvoiceDialog.vue"
import { useDialogSubmit } from "@/composables/useDialogSubmit"
import { useToast } from "@/composables/useToast"
import { useShift } from "@/composables/useShift"
import {
	DEFAULT_CURRENCY,
	formatCurrency as formatCurrencyUtil,
	formatCurrencyNumber,
} from "@/utils/currency"
import { isOffline } from "@/utils/offline/offlineState"
import { canCreateReturn, shortInvoiceNo } from "@/utils/invoice"
import { copyInvoiceImage } from "@/utils/invoiceImage"
import { formatStatementQuantity, printCustomerStatement } from "@/utils/printCustomerStatement"
import { useWhatsAppStatement } from "@/composables/useWhatsAppStatement"
import { call, LoadingIndicator } from "frappe-ui"
import { computed, ref, watch } from "vue"
import { __ } from "@/utils/translation"

const props = defineProps({
	modelValue: Boolean,
	customer: {
		type: [String, Object],
		default: null,
	},
	posProfile: String,
	currency: {
		type: String,
		default: DEFAULT_CURRENCY,
	},
	company: {
		type: String,
		default: "",
	},
})

const emit = defineEmits([
	"update:modelValue",
	"print-invoice",
	"payment-completed",
])

const { showSuccess, showError, showInfo } = useToast()
const { currentShift } = useShift()
const {
	sharingCustomer,
	downloadingCustomer,
	copyingCustomer,
	shareStatement,
	downloadStatement,
	copyStatement,
} = useWhatsAppStatement()

const show = computed({
	get: () => props.modelValue,
	set: (val) => emit("update:modelValue", val),
})

const loading = ref(false)
const payingLump = ref(false)

const statement = ref(null)
const expandedInvoices = ref(new Set())
const activeFilter = ref("all")
const activeTab = ref("statement")
const showLumpSumPayment = ref(false)
const showSinglePayment = ref(false)
const selectedSingleInvoice = ref(null)
const showReturnDialog = ref(false)
const selectedInvoiceForReturn = ref(null)

const customerName = computed(() => {
	if (typeof props.customer === "object" && props.customer) {
		return props.customer.customer_name || props.customer.name
	}
	return props.customer
})

const customerId = computed(() => {
	if (typeof props.customer === "object" && props.customer) {
		return props.customer.name || props.customer.customer_name
	}
	return props.customer
})

const sortOrder = ref("newest")

const sortOptions = computed(() => [
	{ value: "newest", label: __("Newest") },
	{ value: "oldest", label: __("Oldest") },
	{ value: "amount", label: __("Highest amount") },
])

function sortInvoices(list) {
	const arr = [...list]
	if (sortOrder.value === "oldest") {
		arr.sort(
			(a, b) =>
				new Date(a.posting_date) - new Date(b.posting_date) ||
				new Date(a.creation) - new Date(b.creation),
		)
	} else if (sortOrder.value === "amount") {
		arr.sort((a, b) => Math.abs(b.grand_total) - Math.abs(a.grand_total))
	} else {
		arr.sort(
			(a, b) =>
				new Date(b.posting_date) - new Date(a.posting_date) ||
				new Date(b.creation) - new Date(a.creation),
		)
	}
	return arr
}

// Frontend-only sort — the backend order_by (posting_date asc) is left untouched
// because pay_customer_due depends on it for FIFO allocation.
const allInvoices = computed(() => {
	if (!statement.value) return []
	return sortInvoices([
		...(statement.value.due_invoices || []),
		...(statement.value.settled_invoices || []),
	])
})

const dueInvoicedTotal = computed(() => {
	if (!statement.value) return 0
	return (statement.value.due_invoices || [])
		.reduce((s, i) => s + Number.parseFloat(i.grand_total || 0), 0)
})

// Explicit scope preview so the cashier is never surprised by what "Pay Due" covers.
const lumpSumTitleSuffix = computed(() => {
	const due = statement.value?.due_invoices || []
	if (due.length === 0) return ""
	if (due.length <= 3) return due.map((i) => shortInvoiceNo(i.name)).join(", ")
	return __("{0} invoices", [due.length])
})

const filterChips = computed(() => [
	{ value: "all", label: __("All ({0})", [allInvoices.value.length]) },
	{
		value: "unpaid",
		label: __("Unpaid ({0})", [
			allInvoices.value.filter((i) => i.status === "Unpaid" && !i.is_return)
				.length,
		]),
	},
	{
		value: "partly_paid",
		label: __("Partly Paid ({0})", [
			allInvoices.value.filter((i) => i.status === "Partly Paid").length,
		]),
	},
	{
		value: "overdue",
		label: __("Overdue ({0})", [
			allInvoices.value.filter((i) => i.status === "Overdue").length,
		]),
	},
	{
		value: "paid",
		label: __("Paid ({0})", [
			allInvoices.value.filter(
				(i) =>
					i.status === "Paid" || (i.outstanding_amount <= 0 && !i.is_return),
			).length,
		]),
	},
])

const filteredInvoices = computed(() => {
	const all = allInvoices.value
	switch (activeFilter.value) {
		case "unpaid":
			return all.filter((i) => i.status === "Unpaid" && !i.is_return)
		case "partly_paid":
			return all.filter((i) => i.status === "Partly Paid")
		case "overdue":
			return all.filter((i) => i.status === "Overdue")
		case "paid":
			return all.filter(
				(i) =>
					i.status === "Paid" || (i.outstanding_amount <= 0 && !i.is_return),
			)
		default:
			return all
	}
})

// Aggregate line items from invoices that still carry a balance, grouped by item, for the
// "Items on Credit" tab. NOTE: a Partly Paid invoice contributes its full line quantity
// here even though part of it has been paid — these are items on invoices with a balance,
// not literally "unpaid items". Weighting by paid ratio would be meaningless to a cashier
// (a physical item was either taken or not), so we label the tab honestly instead.
const creditItems = computed(() => {
	if (!statement.value) return []
	const byItem = new Map()
	for (const inv of statement.value.due_invoices || []) {
		for (const item of inv.items || []) {
			const key = item.item_code
			const qty = Number.parseFloat(item.qty || 0)
			const amount = Number.parseFloat(item.amount || 0)
			const existing = byItem.get(key)
			if (existing) {
				existing.total_qty += qty
				existing.total_amount += amount
				existing.invoices.push({ invoice: inv.name, qty, amount, posting_date: inv.posting_date })
			} else {
				byItem.set(key, {
					item_code: item.item_code,
					item_name: item.item_name,
					uom: item.uom,
					total_qty: qty,
					total_amount: amount,
					invoices: [{ invoice: inv.name, qty, amount, posting_date: inv.posting_date }],
				})
			}
		}
	}
	return [...byItem.values()]
})

const itemSortOrder = ref("amount")
const itemFilterText = ref("")
const expandedCreditItems = ref(new Set())

const filteredSortedCreditItems = computed(() => {
	let list = creditItems.value
	const q = itemFilterText.value.trim().toLowerCase()
	if (q) {
		list = list.filter(
			(i) =>
				i.item_name.toLowerCase().includes(q) || i.item_code.toLowerCase().includes(q),
		)
	}
	list = [...list]
	if (itemSortOrder.value === "qty") {
		list.sort((a, b) => b.total_qty - a.total_qty)
	} else {
		list.sort((a, b) => b.total_amount - a.total_amount)
	}
	return list
})

// Statement/print/share surfaces need a "Cash loan" pseudo-item appended (blank
// qty, amount = total outstanding loan balance) -- server-side twin is
// pos_next.api.customer_statement._aggregate_credit_items. Keep both in sync.
// The "Items on Credit" tab (creditItems above) stays items-only on purpose --
// a loan isn't merchandise, so it has no place in a restocking/tracking view.
const statementItems = computed(() => {
	const items = [...creditItems.value]
	const loanTotal = Number.parseFloat(statement.value?.summary?.total_loans || 0)
	if (loanTotal > 0.01) {
		items.push({
			item_code: "__cash_loan__",
			item_name: __("Cash loan"),
			uom: "",
			total_qty: null,
			total_amount: loanTotal,
			is_cash_loan: true,
		})
	}
	return items
})

const creditItemsTotalAmount = computed(() =>
	creditItems.value.reduce((s, i) => s + i.total_amount, 0),
)
const creditItemsTotalQty = computed(() =>
	creditItems.value.reduce((s, i) => s + i.total_qty, 0),
)
const creditItemsInvoiceCount = computed(
	() => (statement.value?.due_invoices || []).length,
)

function shareOfDebtPct(item) {
	if (creditItemsTotalAmount.value <= 0) return 0
	return Math.round((item.total_amount / creditItemsTotalAmount.value) * 100)
}

function toggleCreditItem(itemCode) {
	const next = new Set(expandedCreditItems.value)
	if (next.has(itemCode)) {
		next.delete(itemCode)
	} else {
		next.add(itemCode)
	}
	expandedCreditItems.value = next
}

watch(
	() => props.modelValue,
	(val) => {
		if (val) {
			statement.value = null
			expandedInvoices.value = new Set()
			activeFilter.value = "all"
			activeTab.value = "statement"
			loadStatement()
		}
	},
)

watch(showReturnDialog, (isOpen) => {
	if (!isOpen) selectedInvoiceForReturn.value = null
})

async function loadStatement() {
	if (!customerId.value) return
	loading.value = true
	try {
		const result = await call(
			"pos_next.api.customer_dues.get_customer_due_statement",
			{
				customer: customerId.value,
				pos_profile: props.posProfile || undefined,
				company: props.company || undefined,
			},
		)
		statement.value = result
		// Expand invoices the cashier acts on by default; settled ones stay collapsed so a
		// customer with a long history doesn't produce an endless scroll.
		expandedInvoices.value = new Set(
			(result.due_invoices || [])
				.filter(
					(i) => Number.parseFloat(i.outstanding_amount) > 0 && !i.is_return,
				)
				.map((i) => i.name),
		)
	} catch (error) {
		showError(error.message || __("Failed to load account statement"))
		statement.value = null
	} finally {
		loading.value = false
	}
}

function expandAll() {
	expandedInvoices.value = new Set(filteredInvoices.value.map((i) => i.name))
}

function collapseAll() {
	expandedInvoices.value = new Set()
}

function toggleInvoice(name) {
	const next = new Set(expandedInvoices.value)
	if (next.has(name)) {
		next.delete(name)
	} else {
		next.add(name)
	}
	expandedInvoices.value = next
}

function openLumpSumPayment() {
	if (showSinglePayment.value) return
	showLumpSumPayment.value = true
}

function openSingleInvoicePayment(invoice) {
	if (showLumpSumPayment.value) return
	selectedSingleInvoice.value = invoice
	showSinglePayment.value = true
}

// Name of the invoice whose image is being rendered
const copyingInvoice = ref(null)

async function copyInvoiceAsImage(invoice) {
	if (copyingInvoice.value) return
	copyingInvoice.value = invoice.name
	try {
		const { method } = await copyInvoiceImage(invoice)
		if (method === "clipboard") {
			showSuccess(__("Invoice image copied"))
		} else {
			showInfo(__("Clipboard unavailable, invoice image downloaded"))
		}
	} catch (error) {
		console.error("Error copying invoice image:", error)
		showError(
			error?.message === "Failed to fetch"
				? __("Failed to create invoice image")
				: error?.message || __("Failed to create invoice image"),
		)
	} finally {
		copyingInvoice.value = null
	}
}

function openReturnModal(invoice) {
	if (isOffline() || !canCreateReturn(invoice)) return
	selectedInvoiceForReturn.value = invoice
	showReturnDialog.value = true
}

async function handleReturnCreated() {
	// A return changes the source invoice status/outstanding amount and the
	// quantities available for another return. Refresh the statement immediately.
	statement.value = null
	await loadStatement()
	emit("payment-completed")
}

async function handleLumpSumCompleted(paymentData) {
	payingLump.value = true
	try {
		const result = await call("pos_next.api.customer_dues.pay_customer_due", {
			customer: customerId.value,
			payments: paymentData.payments,
			pos_profile: props.posProfile || undefined,
			pos_opening_shift: currentShift.value?.name || undefined,
			company: props.company || undefined,
		})
		const count = result.allocations?.length || 0
		const invCount = new Set(result.allocations?.map((a) => a.invoice)).size
		showSuccess(
			__("Paid {0} allocation(s) across {1} invoice(s)", [count, invCount]),
		)
		// Refresh statement
		statement.value = null
		await loadStatement()
		emit("payment-completed")
	} catch (error) {
		showError(error.message || __("Payment failed"))
		await loadStatement()
	} finally {
		payingLump.value = false
	}
}

async function handleSinglePaymentCompleted(paymentData) {
	if (!selectedSingleInvoice.value) return
	try {
		await call("pos_next.api.partial_payments.add_payment_to_partial_invoice", {
			invoice_name: selectedSingleInvoice.value.name,
			payments: paymentData.payments,
			pos_opening_shift: currentShift.value?.name || undefined,
		})
		showSuccess(__("Payment added to {0}", [selectedSingleInvoice.value.name]))
		selectedSingleInvoice.value = null
		showSinglePayment.value = false
		await loadStatement()
		emit("payment-completed")
	} catch (error) {
		showError(error.message || __("Payment failed"))
		await loadStatement()
	}
}

function shareViaWhatsApp() {
	shareStatement(customerId.value, {
		company: props.company,
		posProfile: props.posProfile,
		currency: props.currency,
		customerName: customerName.value,
	})
}

function downloadStatementImageToDevice() {
	downloadStatement(customerId.value, {
		company: props.company,
		posProfile: props.posProfile,
	})
}

function copyStatementImageToClipboard() {
	copyStatement(customerId.value, {
		company: props.company,
		posProfile: props.posProfile,
	})
}

function downloadStatementPdf() {
	try {
		printCustomerStatement({
			companyName: props.company,
			customerName: customerName.value || customerId.value,
			currency: props.currency,
			summary: statement.value.summary,
			creditItems: statementItems.value,
		})
	} catch (e) {
		showError(e.message || __("Popup blocked — check your browser settings."))
	}
}

function handleClose() {
	show.value = false
}

// Paying every invoice a customer owes is destructive — it must never be a keyboard
// shortcut. Esc still closes; Enter/Ctrl+S do nothing here.
useDialogSubmit({
	isOpen: show,
	onSubmit: () => {},
	enter: false,
	ctrlS: false,
	onEscape: handleClose,
})

function formatCurrency(amount) {
	const num = Number.parseFloat(amount || 0)
	if (props.currency === "EGP" && __("EGP") !== "EGP") {
		return `${formatCurrencyNumber(num)} ${__("EGP")}`
	}
	return formatCurrencyUtil(num, props.currency)
}

function formatDate(dateStr) {
	if (!dateStr) return ""
	return new Date(dateStr).toLocaleDateString(undefined, {
		year: "numeric",
		month: "short",
		day: "numeric",
	})
}

function daysOverdue(invoice) {
	if (invoice.is_return || !invoice.due_date) return 0
	const due = new Date(invoice.due_date)
	const diffMs = Date.now() - due.getTime()
	return diffMs > 0 ? Math.floor(diffMs / (1000 * 60 * 60 * 24)) : 0
}

function getInvoiceBorderClass(invoice) {
	if (invoice.is_return) return "border-red-200"
	if (invoice.status === "Overdue") return "border-red-300"
	if (invoice.status === "Partly Paid") return "border-orange-200"
	if (invoice.status === "Unpaid") return "border-orange-200"
	return "border-gray-200"
}

function getStatusBadgeClass(invoice) {
	if (invoice.is_return) return "bg-red-100 text-red-700"
	if (invoice.status === "Overdue") return "bg-red-100 text-red-700"
	if (invoice.status === "Partly Paid") return "bg-orange-100 text-orange-700"
	if (invoice.status === "Unpaid") return "bg-amber-100 text-amber-700"
	return "bg-green-100 text-green-700"
}
</script>

<style scoped>
.fade-enter-active,
.fade-leave-active {
	transition: opacity 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
	opacity: 0;
}

.expand-detail {
	animation: expand-detail-in 180ms ease-out;
}

@keyframes expand-detail-in {
	from {
		opacity: 0;
		transform: translateY(-4px);
	}
	to {
		opacity: 1;
		transform: translateY(0);
	}
}

@media (prefers-reduced-motion: reduce) {
	.expand-detail {
		animation: none;
	}
}
</style>
