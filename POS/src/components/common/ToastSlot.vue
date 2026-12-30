<template>
	<div ref="element" class="pointer-events-none relative shrink-0 min-w-0" data-pos-toast-slot />
</template>
<script setup>
import { onMounted, onBeforeUnmount, ref } from "vue";
import { registerToastSlot } from "@/composables/useToastSlot";
const props = defineProps({ priority: { type: Number, default: 0 } });
const element = ref(null);
const owner = Symbol("toast-slot");
onMounted(() => registerToastSlot(owner, element.value, props.priority));
onBeforeUnmount(() => registerToastSlot(owner, null));
</script>
