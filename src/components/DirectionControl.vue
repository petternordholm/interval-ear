<script setup lang="ts">
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/vue/segmented-control";
import { computed } from "vue";
import type { DirectionChoice } from "../theory";

const model = defineModel<DirectionChoice>({ required: true });

const direction = computed({
  get: () => model.value,
  set: (value: DirectionChoice | null) => {
    if (value) model.value = value;
  },
});
</script>

<template>
  <SegmentedControl v-model:value="direction" aria-label="Direction">
    <SegmentedControlIndicator />
    <SegmentedControlItem value="up">Up</SegmentedControlItem>
    <SegmentedControlItem value="down">Down</SegmentedControlItem>
    <SegmentedControlItem value="either">Either</SegmentedControlItem>
  </SegmentedControl>
</template>
