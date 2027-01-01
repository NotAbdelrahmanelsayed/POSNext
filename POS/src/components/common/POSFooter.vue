<template>
	<footer class="pos-footer-component">
		<div class="footer-content">
			<span class="footer-text" dir="ltr">Powered by Raff</span>
			<span class="footer-sep" aria-hidden="true">·</span>
			<a
				href="https://github.com/NotAbdelrahmanelsayed/POSNext"
				target="_blank"
				rel="noopener"
				class="footer-link"
			>
				الكود المصدري
			</a>
		</div>
	</footer>
</template>

<script setup>
</script>

<style scoped>
.pos-footer-component {
	position: fixed;
	bottom: 0;
	left: 0;
	right: 0;
	width: 100%;
	padding: 10px 20px calc(10px + env(safe-area-inset-bottom, 0px));
	background-color: #f8f9fa;
	border-top: 1px solid #e0e0e0;
	text-align: center;
	font-size: 12px;
	color: #6b7280;
	z-index: 100;
	flex-shrink: 0;
}

.footer-content {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8px;
	white-space: nowrap;
}

.footer-text {
	color: #6b7280;
}

.footer-sep {
	color: #9ca3af;
}

.footer-link {
	color: #6b7280;
	text-decoration: none;
	transition: color 0.2s;
}

.footer-link:hover {
	color: #374151;
	text-decoration: underline;
}
</style>
