<template>
	<Dialog v-model="showDialog" :options="{ title: __('Create Return Invoice'), size: '5xl' }">
		<template #body-content>
			<div class="flex flex-col gap-4">
				<!-- Offline Mode Warning -->
				<div
					v-if="isOffline"
					class="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3"
				>
					<div
						class="flex-shrink-0 w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center"
					>
						<FeatherIcon name="wifi-off" class="w-5 h-5 text-amber-600" />
					</div>
					<div class="flex-1 min-w-0 text-start">
						<h4 class="text-sm font-bold text-amber-900">{{ __("Offline Mode") }}</h4>
						<p class="text-xs text-amber-700 mt-1">
							{{
								__(
									"Return invoices cannot be processed while offline. Please connect to the internet to search for invoices and create returns."
								)
							}}
						</p>
					</div>
				</div>

				<!-- Recent Invoices List -->
				<div>
					<label class="block text-sm text-start font-medium text-gray-700 mb-3">
						{{ __("Select Invoice to Return") }}
					</label>

					<!-- Search Input (filters card list in place) -->
					<div class="mb-3 flex gap-2">
						<div class="flex-1 relative">
							<div class="relative">
								<FeatherIcon
									name="search"
									class="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none"
								/>
								<input
									ref="invoiceSearchInput"
									v-model="invoiceListFilter"
									type="text"
									:placeholder="
										isOffline
											? __('Search unavailable offline')
											: __('Search by invoice number, customer, item or barcode')
									"
									:disabled="isOffline"
									:class="[
										'w-full ps-10 pe-10 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 border rounded-lg text-sm placeholder:text-xs sm:placeholder:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500',
										isOffline
											? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
											: 'border-gray-300',
									]"
									@keydown.enter.prevent="searchInvoiceDirectly"
									@keydown.escape="clearSearch"
									autocomplete="off"
								/>
								<button
									v-if="invoiceListFilter"
									type="button"
									@mousedown.prevent="clearSearch"
									class="absolute end-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
								>
									<FeatherIcon name="x" class="w-4 h-4" />
								</button>
							</div>
						</div>
						<Button
							variant="subtle"
							@click="reloadInvoices"
							:loading="isLoadingInvoices"
							:disabled="isOffline"
							:title="isOffline ? __('Refresh unavailable offline') : __('Refresh')"
						>
							<FeatherIcon name="refresh-cw" class="w-4 h-4" />
						</Button>
					</div>

					<!-- Loading State - Skeleton Loader -->
					<div v-if="isLoadingInvoices" class="flex flex-col gap-2 pe-2">
						<div
							v-for="i in 4"
							:key="i"
							class="skeleton-card bg-white border border-gray-200 rounded-lg p-3"
						>
							<div class="flex items-start gap-3">
								<!-- Avatar skeleton -->
								<div
									class="skeleton-pulse w-10 h-10 rounded-full bg-gray-200 flex-shrink-0"
								></div>
								<!-- Content skeleton -->
								<div class="flex-1 min-w-0">
									<div class="flex items-center gap-2 mb-2">
										<div
											class="skeleton-pulse h-4 w-32 bg-gray-200 rounded"
										></div>
										<div
											class="skeleton-pulse h-5 w-16 bg-gray-200 rounded-full"
										></div>
									</div>
									<div
										class="skeleton-pulse h-3 w-24 bg-gray-200 rounded mb-1"
									></div>
									<div class="skeleton-pulse h-3 w-20 bg-gray-200 rounded"></div>
								</div>
								<!-- Amount skeleton -->
								<div
									class="skeleton-pulse h-5 w-16 bg-gray-200 rounded flex-shrink-0"
								></div>
							</div>
						</div>
					</div>

					<!-- Invoice List -->
					<div v-else class="max-h-96 overflow-y-auto flex flex-col gap-2 pe-2">
						<div
							v-if="!normalizedSearchTerm && displayedInvoiceList.length > 0"
							class="flex items-center justify-between"
						>
							<span class="text-xs font-semibold text-gray-500">
								{{ __("Recent Sales") }}
							</span>
						</div>
						<div
							v-for="invoice in displayedInvoiceList"
							:key="invoice.name"
							role="button"
							tabindex="0"
							@click="openReturnModal(invoice)"
							@keydown.enter.self="openReturnModal(invoice)"
							class="w-full flex-shrink-0 text-start bg-white border border-gray-200 rounded-lg px-3 py-2.5 min-h-[44px] hover:border-blue-400 hover:bg-blue-50/30 active:bg-blue-50 cursor-pointer transition-all"
						>
							<div
								class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3"
							>
								<!-- Invoice Info (Start Side) -->
								<div class="sm:flex-1 min-w-0">
									<div class="flex items-center gap-2 flex-wrap">
										<h4 class="text-sm font-bold text-gray-900">
											{{ shortInvoiceNo(invoice.name) }}
										</h4>
										<span
											:class="[
												'px-2 py-0.5 text-xs font-semibold rounded-full whitespace-nowrap',
												getInvoiceStatusColor(invoice),
											]"
										>
											{{ __(invoice.status) }}
										</span>
									</div>
									<p class="text-xs text-gray-600 mt-1 text-start truncate">
										{{ invoice.customer_name }}
										<span v-if="invoice.contact_mobile" class="text-gray-400">
											•
											<span dir="ltr">{{
												invoice.contact_mobile
											}}</span></span
										>
									</p>
								</div>
								<!-- Amount, Time & Reprint (End Side) -->
								<div
									class="flex items-center justify-between sm:justify-start gap-2 flex-shrink-0"
								>
									<div class="text-start sm:text-end">
										<p class="text-sm font-bold text-gray-900">
											{{ formatCurrency(invoice.grand_total) }}
										</p>
										<p class="text-xs text-gray-500 mt-0.5">
											{{ formatInvoiceTime(invoice) }}
										</p>
									</div>
									<button
										type="button"
										@click.stop="handleReprintInvoice(invoice)"
										:disabled="isOffline || printingInvoiceName === invoice.name"
										:title="__('Print')"
										:aria-label="__('Print')"
										class="inline-flex items-center justify-center gap-1.5 min-w-[44px] min-h-[44px] px-2.5 py-2 rounded-lg border border-gray-200 bg-gray-50 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 active:bg-blue-100 text-xs font-medium text-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
									>
										<svg
											class="w-4 h-4 flex-shrink-0"
											fill="none"
											stroke="currentColor"
											viewBox="0 0 24 24"
											aria-hidden="true"
										>
											<path
												stroke-linecap="round"
												stroke-linejoin="round"
												stroke-width="2"
												d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
											/>
										</svg>
										<span>{{ __("Print") }}</span>
									</button>
								</div>
							</div>
						</div>
						<Button
							v-if="canLoadMore"
							variant="subtle"
							data-testid="load-older-invoices"
							class="w-full min-h-[44px] flex-shrink-0"
							:loading="isLoadingMore"
							:disabled="isLoadingMore"
							@click="loadOlderInvoices"
						>
							{{ __("Show older invoices") }}
						</Button>
						<!-- Searching Indicator -->
						<div
							v-if="isSearching && displayedInvoiceList.length === 0"
							class="text-center py-12"
						>
							<div
								class="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-4"
							>
								<FeatherIcon
									name="loader"
									class="w-8 h-8 text-blue-500 animate-spin"
								/>
							</div>
							<p class="text-sm font-medium text-gray-900 mb-1">
								{{ __("Searching...") }}
							</p>
							<p class="text-xs text-gray-500">
								{{ __("Looking for invoice in database") }}
							</p>
						</div>
						<!-- Enhanced Empty State -->
						<div
							v-else-if="displayedInvoiceList.length === 0"
							class="text-center py-12"
						>
							<!-- Offline Empty State -->
							<template v-if="isOffline">
								<div
									class="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4"
								>
									<FeatherIcon name="wifi-off" class="w-8 h-8 text-amber-500" />
								</div>
								<p class="text-sm font-medium text-gray-900 mb-1 text-center">
									{{ __("No connection") }}
								</p>
								<p class="text-xs text-gray-500 text-center">
									{{ __("Connect to the internet to load invoices") }}
								</p>
							</template>
							<!-- Online Empty State -->
							<template v-else>
								<div
									class="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4"
								>
									<FeatherIcon name="file-text" class="w-8 h-8 text-gray-400" />
								</div>
								<!-- Before any search: nothing recent to return, point to search -->
								<p class="text-sm font-medium text-gray-900 mb-1 text-center">
									{{
										normalizedSearchTerm
											? __("No invoices found")
											: __("No recent sales to return")
									}}
								</p>
								<p class="text-xs text-gray-500 text-center">
									{{
										invoiceListFilter.trim()
											? __(
													"Try a different search term or check the invoice number"
											  )
											: __("Type an invoice number to search all invoices")
									}}
								</p>
							</template>
						</div>
					</div>
				</div>
			</div>
		</template>
		<template #actions>
			<Button variant="subtle" @click="showDialog = false">
				{{ __("Close") }}
			</Button>
		</template>
	</Dialog>

	<!-- Return Process Modal -->
	<Dialog v-model="returnModal.visible" :options="{ title: __('Process Return'), size: '5xl' }">
		<template #body-content>
			<div
				class="space-y-4 max-h-[62vh] sm:max-h-none overflow-y-auto sm:overflow-visible pe-1 sm:pe-0 pb-32 sm:pb-0"
			>
				<!-- Invoice Details -->
				<div
					v-if="originalInvoice"
					class="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl p-4 sm:p-5 border border-blue-100 shadow-sm"
				>
					<!-- Mobile Layout -->
					<div class="sm:hidden flex flex-col gap-3">
						<div class="flex items-start gap-2">
							<FeatherIcon
								name="file-text"
								class="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5"
							/>
							<div class="flex-1 min-w-0">
								<h3 class="text-base font-bold text-gray-900">
									{{ shortInvoiceNo(originalInvoice.name) }}
								</h3>
								<span
									v-if="originalInvoice.status"
									:class="[
										'inline-block mt-1 px-2 py-0.5 text-xs font-semibold rounded-full',
										getInvoiceStatusColor(originalInvoice),
									]"
								>
									{{ __(originalInvoice.status) }}
								</span>
							</div>
						</div>
						<div class="flex flex-col gap-2">
							<div class="text-start">
								<p class="text-xs text-gray-500">{{ __("Customer") }}</p>
								<p class="text-sm font-semibold text-gray-900">
									{{ originalInvoice.customer_name }}
								</p>
							</div>
							<div class="flex items-center justify-between">
								<div class="text-start">
									<p class="text-xs text-gray-500">{{ __("Date") }}</p>
									<p class="text-sm font-semibold text-gray-900">
										{{ formatDate(originalInvoice.posting_date) }}
									</p>
								</div>
								<div class="text-end">
									<p class="text-xs text-gray-500 mb-1">{{ __("Total") }}</p>
									<p class="text-xl font-bold text-gray-900">
										{{ formatCurrency(originalInvoice.grand_total) }}
									</p>
								</div>
							</div>
						</div>
					</div>

					<!-- Desktop Layout -->
					<div class="hidden sm:flex items-start justify-between">
						<div class="flex-1">
							<div class="flex items-center gap-2">
								<FeatherIcon name="file-text" class="w-5 h-5 text-blue-600" />
								<h3 class="text-base font-bold text-gray-900">
									{{ shortInvoiceNo(originalInvoice.name) }}
								</h3>
								<span
									:class="[
										'px-2 py-0.5 text-xs font-semibold rounded-full',
										getInvoiceStatusColor(originalInvoice),
									]"
								>
									{{ __(originalInvoice.status) }}
								</span>
							</div>
							<div class="mt-3 grid grid-cols-2 gap-6">
								<div class="text-start">
									<p class="text-xs text-gray-500 mb-1">{{ __("Customer") }}</p>
									<p class="text-sm font-semibold text-gray-900">
										{{ originalInvoice.customer_name }}
									</p>
								</div>
								<div class="text-start">
									<p class="text-xs text-gray-500 mb-1">{{ __("Date") }}</p>
									<p class="text-sm font-semibold text-gray-900">
										{{ formatDate(originalInvoice.posting_date) }}
									</p>
								</div>
							</div>
						</div>
						<div class="text-end ms-4">
							<p class="text-xs text-gray-500 mb-1">{{ __("Total Amount") }}</p>
							<p class="text-2xl font-bold text-gray-900">
								{{ formatCurrency(originalInvoice.grand_total) }}
							</p>
						</div>
					</div>
				</div>

				<!-- Return Items -->
				<div v-if="originalInvoice">
					<div
						class="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-3 gap-2"
					>
						<label class="text-sm font-medium text-gray-700 text-start">
							{{ __("Select Items to Return") }}
						</label>
						<div class="flex gap-2 self-end sm:self-auto">
							<Button size="sm" variant="subtle" @click="selectAllFilteredItems">
								<span class="text-xs whitespace-nowrap">{{
									__("Select All")
								}}</span>
							</Button>
							<Button size="sm" variant="subtle" @click="deselectAllItems">
								<span class="text-xs whitespace-nowrap">{{
									__("Clear All")
								}}</span>
							</Button>
						</div>
					</div>

					<!-- Search bar for items (shown when more than 7 items) -->
					<div v-if="returnItems.length > 7" class="mb-3 relative">
						<input
							v-model="itemSearchFilter"
							type="text"
							:placeholder="__('Search items by name or code...')"
							class="w-full px-4 py-2.5 ps-10 min-h-[44px] sm:min-h-0 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
						/>
						<FeatherIcon
							name="search"
							class="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400"
						/>
					</div>

					<div class="flex flex-col gap-2 max-h-96 overflow-y-auto pe-2">
						<div
							v-for="(item, index) in filteredReturnItems"
							:key="index"
							@click="toggleItemSelection(item)"
							:class="[
								'flex-shrink-0 bg-white border rounded-lg p-3 min-h-[44px] transition-all duration-200 cursor-pointer',
								item.selected
									? 'border-blue-400 shadow-md bg-blue-50/30'
									: 'border-gray-200 hover:border-gray-300 hover:shadow-sm',
							]"
						>
							<!-- Desktop Layout -->
							<div class="hidden sm:flex items-center gap-3">
								<!-- Checkbox -->
								<input
									type="checkbox"
									v-model="item.selected"
									@click.stop
									class="h-4 w-4 text-blue-600 rounded focus:ring-2 focus:ring-blue-500 cursor-pointer"
								/>

								<!-- Item Info -->
								<div class="flex-1 min-w-0 text-start">
									<h4 class="text-sm font-bold text-gray-900 truncate">
										{{ item.item_name }}
									</h4>
									<p
										v-if="item.serial_no"
										class="text-xs text-gray-600 mt-0.5 break-words"
									>
										<span dir="ltr">{{ formatSerialNumbers(item.serial_no) }}</span>
									</p>
									<p
										v-if="item.already_returned > 0"
										class="text-xs text-amber-600 mt-0.5"
									>
										{{
											__("⚠️ {0} already returned", [item.already_returned])
										}}
									</p>
								</div>

								<!-- Quantity Controls -->
								<div
									class="flex items-center gap-2 bg-gray-50 rounded-lg px-3 py-1.5 border border-gray-200"
									@click.stop
								>
									<span class="text-xs font-medium text-gray-600">{{
										__("Return Qty:")
									}}</span>
									<div class="flex items-center gap-1.5">
										<button
											type="button"
											@click.stop="decrementReturnQuantity(item)"
											:disabled="!item.selected || item.return_qty <= 1"
											class="flex-shrink-0 w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 active:bg-gray-300 text-gray-700 font-bold text-lg transition-colors flex items-center justify-center border border-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
										>
											−
										</button>
										<input
											v-model.number="item.return_qty"
											:max="item.quantity"
											:disabled="!item.selected"
											type="number"
											min="1"
											step="1"
											@change="normalizeItemQuantity(item)"
											@blur="normalizeItemQuantity(item)"
											class="w-12 px-1 py-1 border border-gray-300 rounded-lg text-sm text-center font-bold focus:ring-2 focus:ring-blue-500 focus:border-blue-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
										/>
										<button
											type="button"
											@click.stop="incrementReturnQuantity(item)"
											:disabled="
												!item.selected || item.return_qty >= item.quantity
											"
											class="flex-shrink-0 w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 active:bg-gray-300 text-gray-700 font-bold text-lg transition-colors flex items-center justify-center border border-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
										>
											+
										</button>
									</div>
									<span class="text-xs font-semibold text-gray-700">{{
										__("of {0}", [item.quantity], "item qty")
									}}</span>
								</div>

								<!-- Rate & Amount -->
								<div class="text-center min-w-[100px]">
									<p class="text-sm font-bold text-gray-900">
										{{
											formatCurrency(
												(item.rate_with_tax || item.rate) * item.return_qty
											)
										}}
									</p>
									<p
										class="text-xs text-gray-500 mt-0.5 flex items-center gap-1 flex-wrap justify-center"
									>
										<span
											>{{
												formatCurrency(item.price_list_rate || item.rate)
											}} / {{ item.uom }}</span
										>
										<span
											v-if="item.discount_per_unit > 0"
											class="inline-flex items-center px-1 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700"
											>−{{ formatCurrency(item.discount_per_unit) }}</span
										>
										<span
											v-if="
												item.tax_per_unit > 0 && item.tax_included_in_rate
											"
											class="inline-flex items-center px-1 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-700"
											>{{
												__("incl. {0} tax", [
													formatCurrency(item.tax_per_unit),
												])
											}}</span
										>
										<span
											v-else-if="item.tax_per_unit > 0"
											class="inline-flex items-center px-1 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-700"
											>+{{ formatCurrency(item.tax_per_unit) }}</span
										>
									</p>
								</div>
							</div>

							<!-- Mobile Layout -->
							<div class="sm:hidden flex flex-col gap-3">
								<!-- Item Header with Checkbox and Name -->
								<label
									class="flex items-center gap-2 min-h-[44px] cursor-pointer"
									@click.stop
								>
									<span
										class="inline-flex items-center justify-center min-w-[44px] min-h-[44px] flex-shrink-0"
									>
										<input
											type="checkbox"
											v-model="item.selected"
											class="h-6 w-6 min-h-[24px] min-w-[24px] text-blue-600 rounded-md focus:ring-2 focus:ring-blue-500 cursor-pointer"
										/>
									</span>
									<div class="flex-1 min-w-0 text-start">
										<h4
											class="text-sm font-semibold text-gray-900 leading-tight"
										>
											{{ item.item_name }}
										</h4>
										<p
											v-if="item.serial_no"
											class="text-xs text-gray-600 mt-1 break-words"
										>
											<span dir="ltr">{{
												formatSerialNumbers(item.serial_no)
											}}</span>
										</p>
										<p
											v-if="item.already_returned > 0"
											class="text-xs text-amber-600 mt-1"
										>
											{{
												__("⚠️ {0} already returned", [
													item.already_returned,
												])
											}}
										</p>
									</div>
								</label>

								<!-- Quantity Controls -->
								<div class="flex flex-col gap-2">
									<div class="flex items-center justify-between">
										<span
											class="text-xs font-medium text-gray-600 text-start"
											>{{ __("Return Qty:") }}</span
										>
										<span class="text-xs text-gray-500 text-end">{{
											__("of {0}", [item.quantity], "item qty")
										}}</span>
									</div>
									<div class="flex items-center gap-2" @click.stop>
										<button
											@click.stop="decrementReturnQuantity(item)"
											:disabled="!item.selected || item.return_qty <= 1"
											class="flex-1 min-w-[44px] h-11 rounded-lg bg-white border-2 border-gray-300 flex items-center justify-center text-gray-700 active:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed font-bold text-xl"
										>
											−
										</button>
										<input
											v-model.number="item.return_qty"
											:max="item.quantity"
											:disabled="!item.selected"
											type="number"
											min="1"
											step="1"
											@change="normalizeItemQuantity(item)"
											@blur="normalizeItemQuantity(item)"
											class="w-16 h-11 px-2 border-2 border-gray-300 rounded-lg text-lg text-center font-bold focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
										/>
										<button
											@click.stop="incrementReturnQuantity(item)"
											:disabled="
												!item.selected || item.return_qty >= item.quantity
											"
											class="flex-1 min-w-[44px] h-11 rounded-lg bg-white border-2 border-gray-300 flex items-center justify-center text-gray-700 active:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed font-bold text-xl"
										>
											+
										</button>
									</div>
								</div>

								<!-- Price -->
								<div
									class="flex items-start justify-between gap-2 px-1 pt-2 border-t border-gray-100"
								>
									<span class="text-xs text-gray-600 text-start pt-1">{{
										__("Amount:")
									}}</span>
									<div class="text-end flex flex-col gap-1 min-w-0">
										<p class="text-base font-bold text-gray-900 leading-normal">
											{{
												formatCurrency(
													(item.rate_with_tax || item.rate) *
														item.return_qty
												)
											}}
										</p>
										<p
											class="text-xs text-gray-500 leading-normal flex items-center gap-1 flex-wrap justify-end"
										>
											<span
												>{{
													formatCurrency(
														item.price_list_rate || item.rate
													)
												}} / {{ item.uom }}</span
											>
											<span
												v-if="item.discount_per_unit > 0"
												class="inline-flex items-center px-1 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700"
												>−{{
													formatCurrency(item.discount_per_unit)
												}}</span
											>
											<span
												v-if="
													item.tax_per_unit > 0 &&
													item.tax_included_in_rate
												"
												class="inline-flex items-center px-1 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-700"
												>{{
													__("incl. {0} tax", [
														formatCurrency(item.tax_per_unit),
													])
												}}</span
											>
											<span
												v-else-if="item.tax_per_unit > 0"
												class="inline-flex items-center px-1 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-700"
												>+{{ formatCurrency(item.tax_per_unit) }}</span
											>
										</p>
									</div>
								</div>
							</div>
						</div>
					</div>
					<p v-if="returnItems.length === 0" class="text-center py-8 text-gray-500">
						{{ __("No items available for return") }}
					</p>
				</div>

				<!-- Payment Methods Selection -->
				<div v-if="selectedItems.length > 0">
					<!-- Credit Sale Return Notice -->
					<div
						v-if="isOriginalCreditSale"
						class="bg-amber-50 rounded-xl p-4 border border-amber-200 mb-4 text-start"
					>
						<h4 class="text-sm font-bold text-amber-900 mb-1">
							{{ __("Credit Sale Return") }}
						</h4>
						<p class="text-xs text-amber-800">
							{{
								__(
									"This invoice was paid on account (credit sale). The return will reverse the accounts receivable balance. No cash refund will be processed."
								)
							}}
						</p>
					</div>

					<!-- Add to Customer Credit Option (only for non-credit sales and non-walk-in customers) -->
					<div
						v-if="!isOriginalCreditSale && !isWalkInCustomer"
						class="bg-emerald-50 rounded-xl p-4 border border-emerald-200 mb-4"
					>
						<label class="flex items-start gap-3 min-h-[44px] sm:min-h-0 cursor-pointer">
							<input
								type="checkbox"
								v-model="addToCustomerCredit"
								class="mt-0.5 w-5 h-5 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
							/>
							<div class="flex-1 text-start">
								<span class="text-sm font-bold text-emerald-900">{{
									__("Add to Customer Credit Balance")
								}}</span>
								<p class="text-xs text-emerald-700 mt-1">
									{{
										__(
											"Instead of cash refund, add the return amount to customer credit balance for future purchases."
										)
									}}
								</p>
							</div>
						</label>
					</div>

					<!-- Customer Credit Confirmation Notice -->
					<div
						v-if="addToCustomerCredit && !isOriginalCreditSale && !isWalkInCustomer"
						class="bg-emerald-100 rounded-xl p-4 border border-emerald-300 mb-4 text-start"
					>
						<div class="flex items-center gap-2 mb-2">
							<FeatherIcon name="credit-card" class="w-5 h-5 text-emerald-600" />
							<h4 class="text-sm font-bold text-emerald-900">
								{{ __("Credit Balance") }}
							</h4>
						</div>
						<p class="text-xs text-emerald-800 mb-2">
							{{
								__(
									"The return amount will be added to the customer credit balance. No cash refund will be given."
								)
							}}
						</p>
						<div class="flex justify-between items-center text-sm">
							<span class="text-emerald-700">{{ __("Amount to Credit:") }}</span>
							<span class="font-bold text-emerald-900">{{
								formatCurrency(returnTotal)
							}}</span>
						</div>
					</div>

					<!-- Partially Paid Invoice Notice -->
					<div
						v-if="isPartiallyPaid && !isOriginalCreditSale && !addToCustomerCredit"
						class="bg-blue-50 rounded-xl p-4 border border-blue-200 mb-4 text-start"
					>
						<h4 class="text-sm font-bold text-blue-900 mb-1">
							{{ __("Partially Paid Invoice") }}
						</h4>
						<p class="text-xs text-blue-800 mb-2">
							{{
								__(
									"This invoice was partially paid. The refund will be split proportionally."
								)
							}}
						</p>
						<div class="flex flex-col gap-1 text-xs">
							<div class="flex justify-between items-center">
								<span class="text-blue-700">{{ __("Cash Refund:") }}</span>
								<span class="font-bold text-blue-900">{{
									formatCurrency(maxRefundableAmount)
								}}</span>
							</div>
							<div
								v-if="creditAdjustmentAmount > 0"
								class="flex justify-between items-center"
							>
								<span class="text-blue-700">{{ __("Credit Adjustment:") }}</span>
								<span class="font-bold text-blue-900">{{
									formatCurrency(creditAdjustmentAmount)
								}}</span>
							</div>
						</div>
					</div>

					<!-- Regular Payment Methods (only for non-credit sales and not adding to customer credit) -->
					<div v-if="!isOriginalCreditSale && !addToCustomerCredit">
						<div
							class="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-3 gap-2"
						>
							<label class="text-sm font-medium text-gray-700 text-start">
								{{ __("Refund Payment Methods") }}
							</label>
							<Button
								size="sm"
								variant="subtle"
								@click="addPaymentRow"
								class="self-end sm:self-auto"
							>
								<span class="text-xs">{{ __("+ Add Payment") }}</span>
							</Button>
						</div>

						<div class="flex flex-col gap-3">
							<div
								v-for="(payment, index) in refundPayments"
								:key="index"
								class="bg-white border border-gray-200 rounded-xl p-3 shadow-sm"
							>
								<!-- Desktop: Single Row | Mobile: Two Rows -->
								<div class="flex flex-col sm:flex-row sm:items-center gap-3">
									<!-- Payment Method -->
									<div class="flex items-center gap-2 flex-1">
										<div
											class="flex-shrink-0 w-10 h-10 rounded-lg bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center border border-blue-200 text-blue-600"
										>
											<svg
												class="w-5 h-5"
												fill="none"
												stroke="currentColor"
												viewBox="0 0 24 24"
												aria-hidden="true"
											>
												<rect
													x="2"
													y="6"
													width="20"
													height="12"
													rx="2"
													stroke-width="2"
												/>
												<circle cx="12" cy="12" r="2.5" stroke-width="2" />
											</svg>
										</div>
										<select
											v-model="payment.mode_of_payment"
											:style="paymentSelectStyle"
											class="payment-select flex-1 min-h-[44px] sm:min-h-0 py-2.5 border border-gray-300 rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white appearance-none cursor-pointer hover:border-gray-400 transition-colors ps-3 pe-10"
										>
											<option value="">{{ __("Select method...") }}</option>
											<option
												v-for="method in paymentMethods"
												:key="method.mode_of_payment"
												:value="method.mode_of_payment"
											>
												{{ method.mode_of_payment }}
											</option>
										</select>
									</div>
									<!-- Amount with Counter -->
									<div class="flex items-center gap-2 flex-1">
										<button
											@click="
												payment.amount = Math.max(
													0,
													(payment.amount || 0) - 1
												)
											"
											type="button"
											class="flex-shrink-0 w-11 h-11 sm:w-9 sm:h-9 rounded-lg bg-gray-100 hover:bg-gray-200 active:bg-gray-300 text-gray-700 font-bold text-xl transition-colors flex items-center justify-center border border-gray-300"
										>
											−
										</button>
										<input
											:value="payment.amount"
											@input="
												payment.amount =
													parseFloat($event.target.value) || 0
											"
											@focus="$event.target.select()"
											type="text"
											inputmode="decimal"
											:placeholder="__('Amount')"
											class="flex-1 min-w-0 min-h-[44px] sm:min-h-0 px-3 py-2.5 text-base font-bold text-center border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 hover:border-gray-400 transition-colors"
										/>
										<button
											@click="payment.amount = (payment.amount || 0) + 1"
											type="button"
											class="flex-shrink-0 w-11 h-11 sm:w-9 sm:h-9 rounded-lg bg-gray-100 hover:bg-gray-200 active:bg-gray-300 text-gray-700 font-bold text-xl transition-colors flex items-center justify-center border border-gray-300"
										>
											+
										</button>
									</div>
									<!-- Delete Button -->
									<button
										v-if="refundPayments.length > 1"
										@click="removePaymentRow(index)"
										class="hidden sm:flex flex-shrink-0 w-9 h-9 items-center justify-center text-red-500 hover:text-red-700 hover:bg-red-50 active:bg-red-100 rounded-lg transition-colors"
										:title="__('Remove')"
									>
										<FeatherIcon name="trash-2" class="w-4 h-4" />
									</button>
								</div>
								<!-- Mobile Delete Button -->
								<button
									v-if="refundPayments.length > 1"
									@click="removePaymentRow(index)"
									class="sm:hidden mt-2 w-full py-2 text-sm text-red-600 hover:bg-red-50 active:bg-red-100 rounded-lg transition-colors flex items-center justify-center gap-1"
								>
									<FeatherIcon name="trash-2" class="w-4 h-4" />
									{{ __("Remove") }}
								</button>
							</div>
						</div>

						<!-- Payment Summary -->
						<div
							v-if="showPaymentSummary"
							class="mt-3 p-3 bg-gray-50 rounded-lg border border-gray-200"
						>
							<div class="flex items-center justify-between text-sm">
								<span class="text-gray-600">{{
									isPartiallyPaid
										? __("Refundable Amount:")
										: __("Total Refund:")
								}}</span>
								<span class="font-bold text-gray-900">{{
									formatCurrency(
										isPartiallyPaid ? maxRefundableAmount : returnTotal
									)
								}}</span>
							</div>
							<div class="flex items-center justify-between text-sm mt-1">
								<span class="text-gray-600">{{ __("Payment Total:") }}</span>
								<span
									:class="[
										'font-bold',
										Math.abs(
											totalPaymentAmount -
												(isPartiallyPaid
													? maxRefundableAmount
													: returnTotal)
										) < 0.01
											? 'text-green-600'
											: 'text-red-600',
									]"
								>
									{{ formatCurrency(totalPaymentAmount) }}
								</span>
							</div>
							<p
								v-if="
									Math.abs(
										totalPaymentAmount -
											(isPartiallyPaid ? maxRefundableAmount : returnTotal)
									) >= 0.01
								"
								class="mt-2 text-xs text-amber-600 text-start"
							>
								{{
									isPartiallyPaid
										? __("⚠️ Payment total must equal refundable amount")
										: __("⚠️ Payment total must equal refund amount")
								}}
							</p>
						</div>
					</div>
				</div>

				<!-- Return Summary -->
				<div
					v-if="selectedItems.length > 0"
					class="bg-gradient-to-br from-red-50 to-orange-50 rounded-xl p-4 sm:p-5 border border-red-200 shadow-sm"
				>
					<div class="flex items-center gap-2 mb-3">
						<FeatherIcon
							name="corner-down-left"
							class="w-5 h-5 text-red-600 flex-shrink-0"
						/>
						<h3 class="text-sm font-bold text-gray-900">{{ __("Return Summary") }}</h3>
					</div>
					<div class="flex flex-col gap-2">
						<div class="flex justify-between items-center">
							<span class="text-sm text-gray-600">{{ __("Items to Return:") }}</span>
							<span
								class="px-2 py-1 bg-white rounded-lg text-sm font-bold text-gray-900 border border-red-200"
								>{{ selectedItems.length }}</span
							>
						</div>
						<!-- Breakdown for partially paid invoices -->
						<template v-if="showPartialBreakdown">
							<div
								class="flex justify-between items-center text-sm pt-2 border-t border-red-200"
							>
								<span class="text-gray-600">{{ __("Return Value:") }}</span>
								<span class="font-medium text-gray-700">{{
									formatCurrency(returnTotal)
								}}</span>
							</div>
							<div class="flex justify-between items-center text-sm">
								<span class="text-gray-600">{{ __("Credit Adjustment:") }}</span>
								<span class="font-medium text-gray-700"
									>-{{ formatCurrency(creditAdjustmentAmount) }}</span
								>
							</div>
						</template>
						<!-- Final refund amount -->
						<div
							class="flex justify-between items-center pt-2 border-t border-red-200"
						>
							<span class="text-sm sm:text-base font-semibold text-gray-700">{{
								__(summaryRefundLabel)
							}}</span>
							<span class="text-xl sm:text-2xl font-bold text-red-600">{{
								formatCurrency(summaryRefundAmount)
							}}</span>
						</div>
					</div>
				</div>

				<!-- Return Reason -->
				<div v-if="selectedItems.length > 0">
					<label class="block text-sm font-medium text-gray-700 mb-2 text-start">
						{{ __("Return Reason") }}
						<span class="text-gray-400">({{ __("optional") }})</span>
					</label>
					<textarea
						v-model="returnReason"
						rows="3"
						:placeholder="
							__(
								'Enter reason for return (e.g., defective product, wrong item, customer request)...'
							)
						"
						class="w-full px-4 py-3 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none"
					></textarea>
				</div>
			</div>
		</template>
		<template #actions>
			<div
				class="flex flex-col w-full gap-2 sticky bottom-0 bg-white pt-2 sm:static sm:bg-transparent sm:pt-0"
			>
				<p v-if="submitError" class="text-xs text-red-600">{{ submitError }}</p>
				<div
					v-if="selectedItems.length > 0"
					class="sm:hidden flex items-center justify-between pb-2 border-b border-gray-200"
				>
					<span class="text-sm font-semibold text-gray-700">{{
						__(summaryRefundLabel)
					}}</span>
					<span class="text-lg font-bold text-red-600">{{
						formatCurrency(summaryRefundAmount)
					}}</span>
				</div>
				<div
					class="flex flex-col sm:flex-row sm:items-center sm:justify-between w-full gap-2 sm:gap-3"
				>
					<p
						v-if="selectedItems.length > 0"
						class="text-xs text-gray-500 flex-shrink-0 order-2 sm:order-1"
					>
						{{ formatSelectedItemsCount(selectedItems.length) }}
					</p>
					<div
						class="flex gap-2 w-full sm:w-auto sm:ms-auto flex-shrink-0 order-1 sm:order-2"
					>
						<Button
							variant="subtle"
							@click="closeReturnModal"
							class="flex-1 sm:flex-initial min-h-[44px] sm:min-h-0"
						>
							<span class="text-sm">{{ __("Cancel") }}</span>
						</Button>
						<Button
							variant="solid"
							theme="red"
							@click="handleCreateReturn"
							:disabled="!canCreateReturn || isSubmitting"
							:loading="isSubmitting"
							class="flex-1 sm:flex-initial min-h-[44px] sm:min-h-0"
						>
							<span class="text-sm whitespace-nowrap">{{
								__("Create Return")
							}}</span>
						</Button>
					</div>
				</div>
			</div>
		</template>
	</Dialog>

	<!-- Error Dialog -->
	<Dialog v-model="errorDialog.visible" :options="{ title: errorDialog.title, size: 'sm' }">
		<template #body-content>
			<div
				class="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3"
			>
				<FeatherIcon name="alert-triangle" class="h-5 w-5 flex-shrink-0 text-red-600" />
				<div>
					<p class="text-sm font-semibold text-red-700">{{ errorDialog.title }}</p>
					<p class="mt-1 text-sm text-red-600 whitespace-pre-line">
						{{ errorDialog.message }}
					</p>
				</div>
			</div>
		</template>
		<template #actions>
			<div class="flex justify-end w-full">
				<Button variant="solid" theme="red" @click="closeErrorDialog">{{
					__("OK")
				}}</Button>
			</div>
		</template>
	</Dialog>

	<!-- Return Period Expired Dialog -->
	<Dialog
		v-model="returnExpiredDialog.visible"
		:options="{ title: __('Return Period Expired'), size: 'md' }"
	>
		<template #body-content>
			<div class="flex flex-col items-center text-center py-4">
				<!-- Clock/Calendar Icon -->
				<div
					class="w-16 h-16 rounded-full bg-orange-100 flex items-center justify-center mb-4"
				>
					<FeatherIcon name="clock" class="w-8 h-8 text-orange-600" />
				</div>

				<!-- Invoice Number -->
				<h3 class="text-lg font-bold text-gray-900 mb-2">
					{{ shortInvoiceNo(returnExpiredDialog.invoiceName) }}
				</h3>

				<!-- Main Message -->
				<p class="text-gray-600 mb-4">
					{{
						__(
							"This invoice cannot be returned because the return period has expired."
						)
					}}
				</p>

				<!-- Details Box -->
				<div class="w-full bg-gray-50 rounded-lg p-4 space-y-2">
					<div class="flex justify-between text-sm">
						<span class="text-start text-gray-500">{{ __("Invoice Date") }}</span>
						<span class="text-end font-medium text-gray-900">{{
							returnExpiredDialog.invoiceDate
						}}</span>
					</div>
					<div class="flex justify-between text-sm">
						<span class="text-start text-gray-500">{{
							__("Days Since Purchase")
						}}</span>
						<span class="text-end font-medium text-red-600"
							>{{ returnExpiredDialog.daysSince }} {{ __("days") }}</span
						>
					</div>
					<div class="flex justify-between text-sm">
						<span class="text-start text-gray-500">{{
							__("Return Allowed Within")
						}}</span>
						<span class="text-end font-medium text-gray-900"
							>{{ returnExpiredDialog.allowedDays }} {{ __("days") }}</span
						>
					</div>
				</div>

				<!-- Help Text -->
				<p class="text-xs text-gray-500 mt-4">
					{{ __("Please contact your manager if you need to process this return.") }}
				</p>
			</div>
		</template>
	</Dialog>
</template>

<script setup>
import { useBackToClose } from "@/composables/useBackToClose";
const returnRequests = createSubmitRequestTracker();
const awaitingAuthorization = ref(false);
const authorizationToken = ref(null);
const { requireAuthorization } = useAuthorization();
import { useAuthorization } from "@/composables/useAuthorization";
import { isAuthorizationError } from "@/utils/authorizationError";
import { useFormatters } from "@/composables/useFormatters";
import { useOfflineStatus } from "@/composables/useOfflineStatus";
import { useToast } from "@/composables/useToast";
import {
	DEFAULT_CURRENCY,
	DEFAULT_LOCALE,
	formatCurrency as formatCurrencyUtil,
	roundCurrency,
} from "@/utils/currency";
import { formatSerialNumbers } from "@/utils/imei";
import { getInvoiceStatusColor, shortInvoiceNo } from "@/utils/invoice";
import { formatSelectedItemsCount } from "@/utils/arabicCount";
import { printInvoiceByName } from "@/utils/printInvoice";
import {
	RECENT_RETURN_LIMIT,
	formatRecentSaleTime,
	selectRecentReturnSales,
} from "@/utils/recentReturnSales";
import { applyReturnPrecheck, getReturnableQty } from "@/utils/returnPrecheck";
import { filterReturnInvoices } from "@/utils/returnInvoiceFilter";
import { createReturnInvoicePager } from "@/utils/returnInvoicePager";
import { Button, Dialog, FeatherIcon, createResource } from "frappe-ui";
import { createSubmitRequestTracker, existingSaleMismatch } from "@/utils/submitRequestId";
import { computed, onMounted, onUnmounted, reactive, ref, watch } from "vue";

const { showSuccess, showError, showWarning } = useToast();
const { isOffline } = useOfflineStatus();
const { formatTime } = useFormatters();

// ============================================
// Constants (hoisted for performance)
// ============================================
const INVOICE_PATTERN = /^(ACC-SINV|SINV|SI|INV|ACC)/i;
const DATE_FORMAT_OPTIONS = { year: "numeric", month: "short", day: "numeric" };
const SEARCH_DEBOUNCE_MS = 300;
const MIN_SERVER_SEARCH_LENGTH = 2; // the server ignores shorter terms
const INVOICE_PAGE_SIZE = 50;
const SEARCH_PAGE_SIZE = 20;

const props = defineProps({
	modelValue: Boolean,
	posProfile: String,
	posOpeningShift: String,
	currency: { type: String, default: DEFAULT_CURRENCY },
	preselectedInvoice: { type: Object, default: null },
});

const emit = defineEmits(["update:modelValue", "return-created"]);

// Computed getter/setter for v-model pattern (per codebase standard)
const showDialog = computed({
	get: () => props.modelValue,
	set: (val) => emit("update:modelValue", val),
});

// State
const originalInvoice = ref(null);
// Stores the return document created by ERPNext's make_sales_return().
// Contains sales_team, taxes, and other child tables copied from the original invoice.
const preparedReturnDoc = ref(null);
const returnItems = ref([]);
const returnReason = ref("");
const paymentMethods = ref([]);
const defaultCustomer = ref("");
const refundPayments = ref([]);
const invoiceListFilter = ref("");
const showAllLoaded = ref(false); // false: only the few latest sales, as the dialog opens
const searchQueued = ref(false); // typed, waiting for the debounce
const itemSearchFilter = ref("");
const submitError = ref("");
const isSubmitting = ref(false);
// When true, return amount is added to customer credit balance instead of cash refund
const addToCustomerCredit = ref(false);

// Search input ref
const invoiceSearchInput = ref(null);

// Invoice payment tracking
const isOriginalCreditSale = ref(false);
const isPartiallyPaid = ref(false);
const originalPaidAmount = ref(0);
const originalOutstandingAmount = ref(0);

// UI state
const errorDialog = reactive({
	visible: false,
	title: __("Validation Error"),
	message: "",
});
const returnModal = reactive({ visible: false });
const returnExpiredDialog = reactive({
	visible: false,
	invoiceName: "",
	invoiceDate: "",
	daysSince: 0,
	allowedDays: 0,
});

// Resource for loading recent invoices (only those with items available for return)
const loadInvoicesResource = createResource({
	url: "pos_next.api.invoices.get_returnable_invoices",
	auto: false,
	onError: (error) => console.error("Error loading invoices:", error),
});

// Resource for searching all invoices by number, customer, item name or barcode
const searchInvoicesResource = createResource({
	url: "pos_next.api.invoices.search_invoice_by_number",
	auto: false,
	onError: (error) => console.error("Error searching invoices:", error),
});

const showLoadError = () => showError(__("Failed to load recent invoices"));

const recentPager = createReturnInvoicePager(
	(cursor) =>
		loadInvoicesResource.submit({
			cursor,
			limit: INVOICE_PAGE_SIZE,
			pos_profile: props.posProfile,
		}),
	showLoadError
);
const searchPager = createReturnInvoicePager(
	(cursor, searchTerm) =>
		searchInvoicesResource.submit({
			cursor,
			limit: SEARCH_PAGE_SIZE,
			search_term: searchTerm,
			pos_profile: props.posProfile,
		}),
	showLoadError
);
const invoiceList = recentPager.rows;

// Resource for loading payment methods from POS Profile
const loadPaymentMethodsResource = createResource({
	url: "frappe.client.get",
	makeParams() {
		return {
			doctype: "POS Profile",
			name: props.posProfile,
			fields: JSON.stringify(["name", "customer", "payments"]),
		};
	},
	auto: false,
	onSuccess(data) {
		if (data?.customer) {
			defaultCustomer.value = data.customer;
		}
		if (data && data.payments) {
			paymentMethods.value = data.payments;
			// Re-initialize refund payments now that we know the current
			// profile's modes. initializePaymentsFromInvoice() may have
			// already run (from fetchInvoiceResource.onSuccess) before
			// paymentMethods were loaded — in that case it skipped the
			// foreign mode remap. Now that modes are available, re-run
			// to validate and remap any foreign modes from cross-branch
			// returns. See initializePaymentsFromInvoice() JSDoc for details.
			if (originalInvoice.value) {
				initializePaymentsFromInvoice();
			}
		}
	},
	onError(error) {
		console.error("Error loading payment methods:", error);
	},
});

// Resource for fetching a prepared return invoice.
// Uses ERPNext's make_sales_return() which creates a properly structured return document
// with all child tables (sales_team, taxes, etc.) copied from the original invoice.
// This ensures sales commissions are correctly reversed when processing returns.
const fetchInvoiceResource = createResource({
	url: "pos_next.api.invoices.prepare_return_invoice",
	auto: false,
	onSuccess(data) {
		if (data) {
			// Store the complete return document from make_sales_return.
			// This includes sales_team entries needed for commission reversal.
			preparedReturnDoc.value = data;

			// The API returns original invoice data in _original_invoice for reference
			const origInvoice = data._original_invoice || {};

			// Filter items that still have quantity available for return.
			// The API calculates remaining_qty by subtracting previously returned quantities.
			const availableItems = data.items.filter((item) => getReturnableQty(item) > 0);

			if (availableItems.length === 0) {
				showWarning(__("All items from this invoice have already been returned"));
				originalInvoice.value = null;
				preparedReturnDoc.value = null;
				returnItems.value = [];
				return;
			}

			// Store original invoice data for display in the UI
			originalInvoice.value = {
				name: data.return_against,
				customer: data.customer,
				customer_name: origInvoice.customer_name || data.customer_name,
				company: data.company,
				posting_date: origInvoice.posting_date,
				grand_total: origInvoice.grand_total,
				paid_amount: origInvoice.paid_amount,
				outstanding_amount: origInvoice.outstanding_amount,
				payments: origInvoice.payments || [],
				docstatus: 1, // Already validated by backend
				is_return: 0,
			};

			// Map items for UI display and selection.
			// - sales_invoice_item: links to original item row for accurate return tracking
			// - remaining_qty: maximum quantity user can return for this item
			returnItems.value = applyReturnPrecheck(
				availableItems.map((item) => ({
					...item,
					name: item.sales_invoice_item,
					quantity: item.remaining_qty,
					original_qty: item.original_qty,
				}))
			);
			returnItems.value.forEach(normalizeItemQuantity);

			// Calculate payment totals from original invoice for refund handling
			const totalPaidFromPayments =
				origInvoice.payments?.reduce((sum, p) => sum + Math.abs(p.amount || 0), 0) || 0;
			originalPaidAmount.value = origInvoice.paid_amount || totalPaidFromPayments || 0;
			originalOutstandingAmount.value = origInvoice.outstanding_amount || 0;

			// Detect credit sale (Pay on Account): no payments recorded OR full amount outstanding.
			// Credit sales don't require cash refund - they reverse the accounts receivable.
			const hasNoPayments = !origInvoice.payments || origInvoice.payments.length === 0;
			const isFullyUnpaid =
				Math.abs(origInvoice.outstanding_amount - origInvoice.grand_total) < 0.01;
			isOriginalCreditSale.value =
				hasNoPayments || (totalPaidFromPayments < 0.01 && isFullyUnpaid);

			// Detect partial payment: some amount paid but still has outstanding balance.
			// Partial payments require proportional refund calculation.
			isPartiallyPaid.value =
				originalPaidAmount.value > 0 && originalOutstandingAmount.value > 0;

			// Load payment methods if not already loaded
			if (paymentMethods.value.length === 0 && props.posProfile) {
				loadPaymentMethodsResource.reload();
			}

			// Set up refund payment rows based on original invoice payments
			initializePaymentsFromInvoice();
		}
	},
	onError(error) {
		console.error("Error fetching invoice:", error);
		// Close the return modal since we can't proceed
		returnModal.visible = false;
		// Extract and show the actual error message (e.g., return period expired)
		const errorMsg = extractErrorMessage(error, __("Failed to load invoice details"));
		showError(errorMsg);
	},
});

// Resource for submitting the return invoice to the server
const createReturnResource = createResource({
	url: "pos_next.api.invoices.submit_invoice",
	makeParams() {
		// Use the prepared return document as the base.
		// This document was created by ERPNext's make_sales_return() and contains
		// the sales_team entries from the original invoice.
		const baseDoc = preparedReturnDoc.value || {};

		const invoiceData = {
			doctype: "Sales Invoice",
			pos_profile: props.posProfile,
			posa_pos_opening_shift: props.posOpeningShift,
			customer: baseDoc.customer || originalInvoice.value?.customer,
			company: baseDoc.company || originalInvoice.value?.company,
			is_return: 1,
			return_against: baseDoc.return_against || originalInvoice.value?.name,
			// Setting to 0 ensures GL entries point to original invoice,
			// which reduces its outstanding amount and updates its status
			update_outstanding_for_self: 0,
			is_pos: 1,
			update_stock: 1,
			// Include sales_team from the prepared document.
			// This ensures sales commission is reversed for the returned items.
			sales_team:
				baseDoc.sales_team?.map((member) => ({
					sales_person: member.sales_person,
					allocated_percentage: member.allocated_percentage || 0,
				})) || [],
			// Build items array from user's selection with negative quantities for return
			items: selectedItems.value.map((item) => ({
				item_code: item.item_code,
				item_name: item.item_name,
				qty: -Math.abs(item.return_qty),
				rate: item.rate,
				warehouse: item.warehouse,
				uom: item.uom,
				conversion_factor: item.conversion_factor || 1,
				// Link to original invoice item row for accurate return tracking in ERPNext
				sales_invoice_item: item.name,
				// Preserve item-level sales person for commission reversal
				sales_person: item.sales_person || null,
			})),
			// Flag to indicate return amount should be added to customer credit balance
			add_to_customer_balance: addToCustomerCredit.value,
			// A refund is sent as the positive amount handed back; the invoice controller stores it with the return's sign
			// If addToCustomerCredit is true, send empty payments array so outstanding stays negative
			// This negative outstanding becomes customer credit balance
			payments: addToCustomerCredit.value
				? []
				: refundPayments.value.map((payment) => ({
						mode_of_payment: payment.mode_of_payment,
						amount: Math.abs(payment.amount),
				  })),
			remarks: returnReason.value || __("Return against {0}", [originalInvoice.value?.name]),
			authorization_token: authorizationToken.value,
		};

		// The key identifies the return itself. The authorization grant is new on every attempt and
		// is not part of it.
		const { authorization_token: _grant, ...returnPayload } = invoiceData;
		const requestId = returnRequests.idFor(returnPayload);

		// Return in the correct format: invoice as JSON string
		return {
			invoice: JSON.stringify(invoiceData),
			data: JSON.stringify({ client_request_id: requestId }),
		};
	},
	auto: false,
	transform(data) {
		// Check if the response contains an error even on "success"
		if (data && data.exc) {
			throw data;
		}
		return data;
	},
	onSuccess(data) {
		isSubmitting.value = false;
		// An edited return that meets the earlier one made under the same key: do not report this
		// one as done when the other is a different return.
		if (existingSaleMismatch(data, returnTotal.value, returnRequests.edited())) {
			const message = __(
				"Return {0} was already created from an earlier attempt, with a different total. Check Invoice History before creating another return.",
				[data.name]
			);
			submitError.value = message;
			openErrorDialog(message);
			return;
		}
		submitError.value = "";
		returnRequests.reset();
		emit("return-created", data);

		// Closing clears the invoice list; it is loaded again the next time the dialog opens
		closeReturnModal();
		showSuccess(__("Return invoice {0} created successfully", [shortInvoiceNo(data.name)]));
	},
	onError(error) {
		isSubmitting.value = false;
		const errorMsg = extractErrorMessage(error);
		submitError.value = errorMsg;
		console.error("Error creating return - full error object:", error);
		openErrorDialog(errorMsg);
	},
});

// Lifecycle hooks
onMounted(() => {
	if (props.posProfile) {
		loadPaymentMethodsResource.reload();
	}
	document.addEventListener("keydown", handleKeyboardShortcuts);
});

onUnmounted(() => {
	document.removeEventListener("keydown", handleKeyboardShortcuts);
	// Clean up any pending debounced search
	resetServerSearch();
});

// Watchers
watch(
	() => props.modelValue,
	(val) => {
		if (val) {
			// If a preselected invoice is provided, skip showing the invoice list dialog
			// and go directly to the Process Return modal
			if (props.preselectedInvoice?.name) {
				// Don't show the main dialog with invoice list - go directly to return modal
				showDialog.value = false;
				checkValidityAndOpenModal(props.preselectedInvoice.name, true);
			} else {
				// Normal flow - show the invoice selection dialog
				reloadInvoices();
			}
		} else {
			resetForm();
		}
	}
);

// Watch for preselectedInvoice changes to handle subsequent return requests
// This handles the case when the dialog is opened again with a different invoice
watch(
	() => props.preselectedInvoice,
	(newInvoice, oldInvoice) => {
		// Only trigger if modelValue is true and we have a new invoice
		if (props.modelValue && newInvoice?.name && newInvoice.name !== oldInvoice?.name) {
			showDialog.value = false;
			checkValidityAndOpenModal(newInvoice.name, true);
		}
	}
);

// Clear search input when expired dialog closes
watch(
	() => returnExpiredDialog.visible,
	(val) => {
		if (!val) {
			invoiceListFilter.value = "";
		}
	}
);

// Computed properties
const selectedItems = computed(() =>
	returnItems.value.filter((item) => item.selected && item.return_qty > 0)
);

const filteredReturnItems = computed(() => {
	if (!itemSearchFilter.value) return returnItems.value;
	const searchTerm = itemSearchFilter.value.toLowerCase();
	return returnItems.value.filter(
		(item) =>
			item.item_name?.toLowerCase().includes(searchTerm) ||
			item.item_code?.toLowerCase().includes(searchTerm)
	);
});

const hasOpenShift = computed(() => Boolean(props.posOpeningShift));

// Use rate_with_tax (includes tax) for accurate refund calculation
const returnTotal = computed(() =>
	roundCurrency(
		selectedItems.value.reduce(
			(sum, item) =>
				sum + roundCurrency(item.return_qty * (item.rate_with_tax || item.rate)),
			0
		)
	)
);

const totalPaymentAmount = computed(() =>
	roundCurrency(
		refundPayments.value.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0)
	)
);

const maxRefundableAmount = computed(() => {
	if (!originalInvoice.value) return 0;
	if (!isPartiallyPaid.value && !isOriginalCreditSale.value) return returnTotal.value;

	const grandTotal = Math.abs(originalInvoice.value.grand_total) || 1;
	const returnRatio = returnTotal.value / grandTotal;
	return roundCurrency(Math.min(returnTotal.value, originalPaidAmount.value * returnRatio));
});

// Amount that goes toward credit balance (for partially paid invoices)
const creditAdjustmentAmount = computed(() =>
	isPartiallyPaid.value
		? roundCurrency(Math.max(0, returnTotal.value - maxRefundableAmount.value))
		: 0
);

// Summary display helpers for the Return Summary section
const showPartialBreakdown = computed(() => isPartiallyPaid.value && !isOriginalCreditSale.value);
const summaryRefundLabel = computed(() =>
	showPartialBreakdown.value ? "Cash Refund:" : "Refund Amount:"
);
const summaryRefundAmount = computed(() =>
	showPartialBreakdown.value ? maxRefundableAmount.value : returnTotal.value
);
const isWalkInCustomer = computed(() => {
	if (!originalInvoice.value || !defaultCustomer.value) return false;
	return (
		originalInvoice.value.customer === defaultCustomer.value ||
		originalInvoice.value.customer_name === defaultCustomer.value
	);
});
const showPaymentSummary = computed(() => {
	const target = isPartiallyPaid.value ? maxRefundableAmount.value : returnTotal.value;
	const hasMismatch = Math.abs(totalPaymentAmount.value - target) >= 0.01;
	return isPartiallyPaid.value || hasMismatch || refundPayments.value.length > 1;
});

// Cache RTL direction check (only needs to run once per session)
const isRTL = document.documentElement.dir === "rtl";
const paymentSelectStyle = {
	backgroundPosition: isRTL ? "left 12px center" : "right 12px center",
};

const canCreateReturn = computed(() => {
	const hasSelectedItems = selectedItems.value.length > 0;
	if (!hasSelectedItems || !hasOpenShift.value) return false;
	// Credit sale returns and "add to customer credit" returns don't need payment validation
	if (isOriginalCreditSale.value || addToCustomerCredit.value) return true;

	const payments = refundPayments.value;
	if (isPartiallyPaid.value) {
		if (!payments.length) return true;
		const hasValidPayments = payments.every(
			(payment) => payment.mode_of_payment && payment.amount >= 0
		);
		return (
			hasValidPayments &&
			Math.abs(totalPaymentAmount.value - maxRefundableAmount.value) < 0.01
		);
	}

	if (!payments.length) return false;
	const hasValidPayments = payments.every(
		(payment) => payment.mode_of_payment && payment.amount > 0
	);
	return hasValidPayments && Math.abs(totalPaymentAmount.value - returnTotal.value) < 0.01;
});

// Memoized search term to avoid recalculating in multiple computeds
const normalizedSearchTerm = computed(() => invoiceListFilter.value?.trim() || "");

// Matches among the loaded invoices show at once; the server's matches are added below them
const filteredInvoiceList = computed(() => {
	const local = filterReturnInvoices(invoiceList.value, normalizedSearchTerm.value);
	const known = new Set(local.map((invoice) => invoice.name));
	return [...local, ...searchPager.rows.value.filter((invoice) => !known.has(invoice.name))];
});

const recentSalesList = computed(() =>
	selectRecentReturnSales(invoiceList.value, {
		posOpeningShift: props.posOpeningShift,
		posProfile: props.posProfile,
		limit: RECENT_RETURN_LIMIT,
	})
);

const allLoadedSales = computed(() =>
	selectRecentReturnSales(invoiceList.value, {
		posProfile: props.posProfile,
		limit: Number.POSITIVE_INFINITY,
	})
);

const displayedInvoiceList = computed(() => {
	if (normalizedSearchTerm.value) return filteredInvoiceList.value;
	return showAllLoaded.value ? allLoadedSales.value : recentSalesList.value;
});

// The skeleton is for the first page only; the next pages load under the rows already shown
const isLoadingInvoices = computed(
	() => recentPager.loading.value && invoiceList.value.length === 0
);
const isSearching = computed(() => searchQueued.value || searchPager.loading.value);
const isLoadingMore = computed(() =>
	normalizedSearchTerm.value ? searchPager.loading.value : recentPager.loading.value
);
const hasHiddenSales = computed(
	() => !showAllLoaded.value && allLoadedSales.value.length > recentSalesList.value.length
);
const canLoadMore = computed(() => {
	if (isOffline.value) return false;
	if (normalizedSearchTerm.value) return searchPager.hasMore.value;
	return hasHiddenSales.value || recentPager.hasMore.value;
});

function loadOlderInvoices() {
	if (normalizedSearchTerm.value) return searchPager.loadMore();
	// The first press shows the sales already loaded; after that each press loads a page
	const onlyReveal = hasHiddenSales.value;
	showAllLoaded.value = true;
	if (!onlyReveal) return recentPager.loadMore();
}

function reloadInvoices() {
	showAllLoaded.value = false;
	recentPager.load();
	if (normalizedSearchTerm.value) queueServerSearch(normalizedSearchTerm.value);
}

// Debounce timer for server search (will be cleaned up on unmount)
let serverSearchTimeout = null;

// Helper to check if search term looks like an invoice number
const looksLikeInvoiceNumber = (term) => INVOICE_PATTERN.test(term) || term.includes("-");

function resetServerSearch() {
	clearTimeout(serverSearchTimeout);
	serverSearchTimeout = null;
	searchQueued.value = false;
	searchPager.reset();
}

function runServerSearch(searchTerm) {
	resetServerSearch();
	searchPager.load(searchTerm);
}

function queueServerSearch(searchTerm) {
	resetServerSearch();
	if (isOffline.value || searchTerm.length < MIN_SERVER_SEARCH_LENGTH) return;
	searchQueued.value = true;
	serverSearchTimeout = setTimeout(() => runServerSearch(searchTerm), SEARCH_DEBOUNCE_MS);
}

// A new search term starts a new list
watch(normalizedSearchTerm, queueServerSearch);

// Auto-populate payment amount when return total changes (single payment only)
function syncSingleRefund() {
	if (!returnModal.visible || isOriginalCreditSale.value) return;
	if (refundPayments.value.length !== 1 || returnTotal.value <= 0) return;

	refundPayments.value[0].amount = isPartiallyPaid.value
		? maxRefundableAmount.value
		: returnTotal.value;
}
watch(returnTotal, syncSingleRefund);

// Methods
function extractErrorMessage(error, fallbackMessage = __("Failed to create return invoice")) {
	if (!error) return fallbackMessage;
	if (error.messages?.length) return error.messages.join(", ");

	if (error._server_messages) {
		try {
			const serverMessages = JSON.parse(error._server_messages);
			const firstMessage = serverMessages[0] && JSON.parse(serverMessages[0]);
			if (firstMessage?.message) return firstMessage.message;
		} catch (parseError) {
			// Ignore JSON parse errors, continue to other extraction methods
		}
	}

	if (typeof error.exc === "string") {
		const validationMatch = error.exc.match(/ValidationError: (.+?)\\n/);
		if (validationMatch) return validationMatch[1];
	}

	if (error.httpStatusText && error.httpStatusText !== "Expectation Failed")
		return error.httpStatusText;
	if (error.message && error.message !== "ValidationError") return error.message;
	return fallbackMessage;
}

function openErrorDialog(message, title = __("Validation Error")) {
	Object.assign(errorDialog, { visible: true, title, message });
}

function closeErrorDialog() {
	errorDialog.visible = false;
}

function normalizeItemQuantity(item) {
	const maxQuantity = Number(item.quantity) || 0;
	const currentQuantity = Number(item.return_qty);
	const validQuantity = Number.isFinite(currentQuantity) ? currentQuantity : 1;
	// Less than one may be left of an item sold by weight or length
	const minQuantity = maxQuantity ? Math.min(1, maxQuantity) : 1;
	item.return_qty = Math.max(minQuantity, Math.min(validQuantity, maxQuantity || validQuantity));
}

function validateSelectedItems() {
	const invalidItems = selectedItems.value.filter((item) => item.return_qty > item.quantity);
	if (!invalidItems.length) return true;

	invalidItems.forEach(normalizeItemQuantity);
	const errorDetails = invalidItems
		.map((item) => __("{0}: maximum {1}", [item.item_name || item.item_code, item.quantity]))
		.join("\n");
	const errorMessage = __("Adjust return quantities before submitting.\n\n{0}", [errorDetails]);
	submitError.value = errorMessage;
	openErrorDialog(errorMessage);
	return false;
}

function addPaymentRow() {
	refundPayments.value.push({ mode_of_payment: "", amount: 0 });
}

function removePaymentRow(paymentIndex) {
	refundPayments.value.splice(paymentIndex, 1);
}

/**
 * Cross-branch return — frontend safety net (Layer 2).
 *
 * Pre-fills refund payment rows from the original invoice's payments.
 * The backend (prepare_return_invoice) already remaps foreign payment modes
 * by type (Cash→Cash, Bank→Bank) via _remap_foreign_payment_modes. This
 * function provides a second line of defense: if a mode in the original
 * invoice doesn't exist in the current POS profile's paymentMethods, it
 * falls back to the profile's default (first) mode.
 *
 * Timing:
 *   - Called from fetchInvoiceResource.onSuccess (may run before
 *     paymentMethods are loaded from the async profile fetch).
 *   - If paymentMethods is empty, we skip the remap and trust the
 *     backend's remapped values. loadPaymentMethodsResource.onSuccess
 *     will re-call this function once methods are available.
 *
 * The payment mode dropdown (<select>) only shows modes from the current
 * profile's paymentMethods. A foreign mode would appear as an unselectable
 * value, so this remap also ensures the dropdown works correctly.
 */
function initializePaymentsFromInvoice() {
	if (isOriginalCreditSale.value) {
		refundPayments.value = [];
		return;
	}

	const defaultMode = paymentMethods.value[0]?.mode_of_payment || "";

	const invoicePayments = originalInvoice.value?.payments;
	if (invoicePayments?.length) {
		// Only remap when paymentMethods are loaded. When null (not yet loaded),
		// the backend has already remapped via _remap_foreign_payment_modes,
		// so the modes are safe to use as-is.
		const currentModes = paymentMethods.value.length
			? new Set(paymentMethods.value.map((m) => m.mode_of_payment))
			: null;

		refundPayments.value = invoicePayments.map((payment) => ({
			mode_of_payment:
				currentModes && !currentModes.has(payment.mode_of_payment)
					? defaultMode
					: payment.mode_of_payment,
			amount: isPartiallyPaid.value ? 0 : Math.abs(payment.amount),
		}));
	} else {
		refundPayments.value = [
			{
				mode_of_payment: defaultMode,
				amount: 0,
			},
		];
	}
	// The original payment is more than what is left to refund after an earlier return
	syncSingleRefund();
}

// Resource for checking invoice return validity (defined early for use in helpers)
const checkInvoiceValidityResource = createResource({
	url: "pos_next.api.invoices.check_invoice_return_validity",
	auto: false,
});

/**
 * Shared validity handler - processes validity response and shows appropriate UI
 * Returns true if invoice is valid, false otherwise
 */
function handleValidityResponse(validity) {
	if (validity.valid) return true;

	if (validity.error_type === "return_period_expired") {
		Object.assign(returnExpiredDialog, {
			invoiceName: validity.invoice_name,
			invoiceDate: validity.invoice_date,
			daysSince: validity.days_since,
			allowedDays: validity.allowed_days,
			visible: true,
		});
	} else if (validity.error_type === "not_found") {
		showError(validity.message || __("Invoice not found"));
	} else {
		showError(validity.message || __("Cannot process return for this invoice"));
	}
	return false;
}

const printingInvoiceName = ref(null);

/**
 * Reprint receipt for a recent sale without opening the return form
 */
async function handleReprintInvoice(invoice) {
	if (!invoice?.name || isOffline.value || printingInvoiceName.value) return;
	printingInvoiceName.value = invoice.name;
	try {
		await printInvoiceByName(invoice.name);
	} catch (error) {
		console.error("Error printing invoice:", error);
		showError(error?.message || __("Print"));
	} finally {
		printingInvoiceName.value = null;
	}
}

/**
 * Opens return modal after fetching invoice details
 */
function openReturnModal(invoice) {
	submitError.value = "";
	fetchInvoiceResource.fetch({
		invoice_name: invoice.name,
		pos_opening_shift: props.posOpeningShift,
	});
	returnModal.visible = true;
}

/**
 * Check validity and open return modal if valid
 * @param {string} invoiceName - Invoice name to check
 * @param {boolean} fallbackOnError - If true, opens modal directly on validity check error
 */
async function checkValidityAndOpenModal(invoiceName, fallbackOnError = false) {
	try {
		const validity = await checkInvoiceValidityResource.fetch({
			invoice_name: invoiceName,
		});
		if (handleValidityResponse(validity)) {
			fetchInvoiceResource.fetch({
				invoice_name: invoiceName,
				pos_opening_shift: props.posOpeningShift,
			});
			returnModal.visible = true;
		}
	} catch (error) {
		console.error("Error checking invoice validity:", error);
		if (fallbackOnError) {
			// Fallback to direct open if validity check fails
			openReturnModal({ name: invoiceName });
		} else {
			showError(__("Failed to check invoice"));
		}
	}
}

/**
 * Enter opens a typed invoice number directly. Anything else, like a scanned barcode, is searched
 * at once instead of waiting for the debounce.
 */
async function searchInvoiceDirectly() {
	const searchTerm = normalizedSearchTerm.value;
	if (!searchTerm) return;
	if (!looksLikeInvoiceNumber(searchTerm)) {
		if (searchQueued.value) runServerSearch(searchTerm);
		return;
	}
	await checkValidityAndOpenModal(searchTerm, false);
}

function closeReturnModal() {
	returnModal.visible = false;
	resetForm();
	// Notify parent that the return dialog is closed
	emit("update:modelValue", false);
}

function selectAllFilteredItems() {
	filteredReturnItems.value.forEach((item) => {
		item.selected = true;
		item.return_qty = item.quantity;
	});
}

function deselectAllItems() {
	returnItems.value.forEach((item) => {
		item.selected = false;
	});
}

function toggleItemSelection(item) {
	item.selected = !item.selected;
	if (item.selected && item.return_qty === 0) {
		item.return_qty = item.quantity;
	}
}

function handleKeyboardShortcuts(event) {
	if (!returnModal.visible) return;

	const isModifierPressed = event.ctrlKey || event.metaKey;

	// Ctrl/Cmd+A selects all filtered items (respects search filter)
	if (isModifierPressed && event.key === "a") {
		event.preventDefault();
		selectAllFilteredItems();
	}
	if (
		isModifierPressed &&
		event.key === "Enter" &&
		canCreateReturn.value &&
		!isSubmitting.value
	) {
		event.preventDefault();
		handleCreateReturn();
	}
	if (event.key === "Escape" && !awaitingAuthorization.value) closeReturnModal();
}

function incrementReturnQuantity(item) {
	if (item.return_qty < item.quantity) {
		item.return_qty++;
	}
}

function decrementReturnQuantity(item) {
	if (item.return_qty > 1) {
		item.return_qty--;
	}
}

async function handleCreateReturn() {
	// awaitingAuthorization: a second press while the manager's approval is open would start a
	// second approval and a second return
	if (!canCreateReturn.value || isSubmitting.value || awaitingAuthorization.value) return;
	if (!hasOpenShift.value) {
		const message = __("Open a shift before creating a return invoice.");
		submitError.value = message;
		openErrorDialog(message);
		return;
	}

	if (!validateSelectedItems()) {
		return;
	}

	submitError.value = "";

	const returnAgainst = preparedReturnDoc.value?.return_against || originalInvoice.value?.name;
	const action = returnAgainst ? "Sales Invoice Return" : "Sales Return Without Invoice";

	authorizationToken.value = null;
	awaitingAuthorization.value = true;
	let grant;
	try {
		grant = await requireAuthorization(action, {
			pos_profile: props.posProfile,
			return_against: returnAgainst,
			customer: preparedReturnDoc.value?.customer || originalInvoice.value?.customer,
			amount: returnTotal.value,
		});
	} finally {
		awaitingAuthorization.value = false;
	}

	if (!grant) return;

	if (!originalInvoice.value) {
		openErrorDialog(
			__("This return was closed before authorization completed. Please start again.")
		);
		return;
	}

	authorizationToken.value = grant.grant_token || null;
	isSubmitting.value = true;

	try {
		await submitReturnOnce();
	} catch (error) {
		let failure = error;

		if (isAuthorizationError(failure) && !authorizationToken.value) {
			try {
				const retryGrant = await requireAuthorization(
					action,
					{
						pos_profile: props.posProfile,
						return_against: returnAgainst,
						customer:
							preparedReturnDoc.value?.customer || originalInvoice.value?.customer,
						amount: returnTotal.value,
					},
					{ force: true }
				);

				if (!retryGrant) return;
				if (retryGrant.grant_token) {
					authorizationToken.value = retryGrant.grant_token;
					await submitReturnOnce();
					return;
				}
			} catch (retryError) {
				failure = retryError;
			}
		}

		console.error("Caught error in handleCreateReturn:", failure);
		if (!submitError.value) {
			const errorMsg = extractErrorMessage(failure);
			submitError.value = errorMsg;
			openErrorDialog(errorMsg);
		}
	} finally {
		isSubmitting.value = false;
		authorizationToken.value = null;
	}
}

async function submitReturnOnce() {
	const result = await createReturnResource.submit();

	if (result && result.exc) {
		throw result;
	}
	return result;
}

function resetForm() {
	returnRequests.reset(); // a new return, a new key
	// Reset invoice and return document state
	originalInvoice.value = null;
	preparedReturnDoc.value = null;
	returnItems.value = [];
	returnReason.value = "";
	refundPayments.value = [];

	// Reset list and search state
	recentPager.reset();
	resetServerSearch();
	showAllLoaded.value = false;
	invoiceListFilter.value = "";
	itemSearchFilter.value = "";

	// Reset submission state
	submitError.value = "";
	isSubmitting.value = false;

	// Reset modal/dialog state
	returnModal.visible = false;
	errorDialog.visible = false;
	errorDialog.message = "";

	// Reset payment tracking state
	isOriginalCreditSale.value = false;
	isPartiallyPaid.value = false;
	originalPaidAmount.value = 0;
	originalOutstandingAmount.value = 0;

	// Reset customer credit option
	addToCustomerCredit.value = false;
}

// Date formatter instance (reused for performance)
const dateFormatter = new Intl.DateTimeFormat(DEFAULT_LOCALE, DATE_FORMAT_OPTIONS);

function formatDate(dateStr) {
	if (!dateStr) return "";
	return dateFormatter.format(new Date(dateStr));
}

function getLocalTodayIso() {
	const now = new Date();
	const year = now.getFullYear();
	const month = String(now.getMonth() + 1).padStart(2, "0");
	const day = String(now.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

function formatInvoiceTime(invoice) {
	return formatRecentSaleTime(invoice, {
		formatTime,
		formatDate,
		today: getLocalTodayIso(),
	});
}

function formatCurrency(amount) {
	return formatCurrencyUtil(Number.parseFloat(amount || 0), props.currency);
}

function clearSearch() {
	invoiceListFilter.value = "";
	invoiceSearchInput.value?.focus();
}

useBackToClose(showDialog, () => { showDialog.value = false; });
// Match the process window's X: leave its parent invoice list open.
useBackToClose(() => returnModal.visible, () => { returnModal.visible = false; });
useBackToClose(() => errorDialog.visible, closeErrorDialog);
useBackToClose(() => returnExpiredDialog.visible, () => { returnExpiredDialog.visible = false; });
</script>

<style scoped>
/* Custom scrollbar for items list */
.overflow-y-auto::-webkit-scrollbar {
	width: 8px;
}

.overflow-y-auto::-webkit-scrollbar-track {
	background: #f1f1f1;
	border-radius: 4px;
}

.overflow-y-auto::-webkit-scrollbar-thumb {
	background: #cbd5e1;
	border-radius: 4px;
}

.overflow-y-auto::-webkit-scrollbar-thumb:hover {
	background: #94a3b8;
}

/* Smooth transitions */
input[type="number"]::-webkit-inner-spin-button,
input[type="number"]::-webkit-outer-spin-button {
	opacity: 1;
}

/* Payment select dropdown - arrow icon via background-image, position handled by inline style */
.payment-select {
	background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%236B7280'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'/%3E%3C/svg%3E");
	background-repeat: no-repeat;
	background-size: 20px;
}

/* Skeleton loading animation */
.skeleton-pulse {
	animation: skeleton-pulse 1.5s ease-in-out infinite;
}

@keyframes skeleton-pulse {
	0%,
	100% {
		opacity: 1;
	}
	50% {
		opacity: 0.4;
	}
}

.skeleton-card {
	animation: skeleton-fade-in 0.3s ease-out;
}

@keyframes skeleton-fade-in {
	from {
		opacity: 0;
		transform: translateY(4px);
	}
	to {
		opacity: 1;
		transform: translateY(0);
	}
}

/* Search highlight styling */
:deep(.search-highlight) {
	background-color: #fef08a;
	padding: 0 2px;
	border-radius: 2px;
	font-weight: 600;
}
</style>
