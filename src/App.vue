<script setup lang="ts">
import { AudioLines, Play } from "@lucide/vue";
import { Button } from "@ui-sdk/vue/button";
import { Toolbar, ToolbarButton, ToolbarSeparator } from "@ui-sdk/vue/toolbar";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { audioContext, canPlay, scheduleNote, stopNotes } from "./audio";
import DirectionControl from "./components/DirectionControl.vue";
import Neck from "./components/Neck.vue";
import SettingsDialog from "./components/SettingsDialog.vue";
import { createBassQuestion, placeLabel, type FretPosition } from "./bass";
import {
  emptyStats,
  loadSettings,
  loadStats,
  saveSettings,
  saveStats,
  type Settings,
  type Stats,
} from "./storage";
import {
  noteLabel,
  noteName,
  noteSpoken,
  presetFor,
  presetTitle,
  relation,
  resultText,
  type Question,
} from "./theory";

const COMPACT_QUERY = "(orientation: landscape) and (max-height: 500px)";

function compactMedia(): MediaQueryList | null {
  if (typeof window.matchMedia !== "function") return null;
  return window.matchMedia(COMPACT_QUERY);
}

const compactList = compactMedia();
const compact = ref(compactList?.matches ?? false);

function onCompactChange() {
  compact.value = compactList?.matches ?? false;
}

const settings = ref<Settings>(loadSettings());
const settingsOpen = ref(false);
const stats = ref<Stats>(loadStats());
const question = ref<Question | null>(null);
const choice = ref<number | null>(null);
const answerAt = ref<FretPosition | null>(null);
const touched = ref<FretPosition | null>(null);
const phase = ref<"ready" | "guess" | "revealed">("ready");
const sounding = ref<"root" | "other" | "fret" | null>(null);
const status = ref("");
const audioError = ref("");
const timers: number[] = [];

watch(settings, (value) => saveSettings(value), { deep: true });
watch(stats, (value) => saveStats(value), { deep: true });

const drill = computed(() => presetTitle(presetFor(settings.value.intervals)));

const prompt = computed(() => {
  if (!question.value) return "G string, fret 4 · example";
  const label = noteLabel(question.value.root);
  if (settings.value.direction === "either") return `Above or below ${label}`;
  return question.value.direction === "up"
    ? `Above ${label}`
    : `Below ${label}`;
});

const rootPitch = computed(() =>
  question.value ? noteName(question.value.root) : "E",
);
const rootMeta = computed(() =>
  question.value ? noteLabel(question.value.root) : "E2 · example",
);
const otherPitch = computed(() => {
  if (!question.value || phase.value !== "revealed")
    return question.value ? "?" : "B";
  return noteName(question.value.target);
});
const otherMeta = computed(() => {
  if (!question.value) return "a fifth above · example";
  if (phase.value !== "revealed") return prompt.value;
  return relation(question.value);
});

const verdict = computed(() => {
  if (!question.value || choice.value === null || phase.value !== "revealed")
    return null;
  return resultText(question.value, choice.value);
});

const scoreLine = computed(() => {
  if (stats.value.heard === 0) return "No notes yet";
  return `${stats.value.streak} streak · ${stats.value.correct}/${stats.value.heard} · ${scorePercent(stats.value)}%`;
});

const compactScore = computed(() => {
  if (stats.value.heard === 0) return "";
  return `${stats.value.streak} streak · ${scorePercent(stats.value)}%`;
});

const barCopy = computed(() => {
  if (audioError.value && phase.value !== "revealed") return audioError.value;
  if (phase.value === "revealed" && verdict.value) return verdict.value.text;
  if (question.value) return prompt.value;
  return "Find the second note on the bass";
});

const barIsVerdict = computed(
  () => phase.value === "revealed" && verdict.value?.text === barCopy.value,
);

const neckLabel = computed(() => {
  if (!question.value)
    return "Bass neck. Play the first note, then choose a string and fret.";
  if (phase.value === "revealed")
    return "Bass neck. The right frets are marked. Click a fret to hear it.";
  return "Bass neck. Choose the note you heard.";
});

function scorePercent(value: Stats): number {
  return Math.round((value.correct / value.heard) * 100);
}

function clearTimers() {
  while (timers.length > 0) {
    const id = timers.pop();
    if (id !== undefined) window.clearTimeout(id);
  }
}

function play(kind: "root" | "target" | "both") {
  const current = question.value;
  if (!current) return;
  if (!canPlay()) {
    audioError.value = "This browser cannot play sound.";
    return;
  }
  stopNotes();
  clearTimers();
  const ctx = audioContext();
  const start = ctx.currentTime + 0.05;
  const duration = 0.95;
  const gap = settings.value.gap;
  const volume = settings.value.volume;
  const named = phase.value === "revealed";

  if (kind === "root" || kind === "both")
    scheduleNote(current.root, start, duration, volume);
  if (kind === "target") scheduleNote(current.target, start, duration, volume);
  if (kind === "both")
    scheduleNote(current.target, start + duration + gap, duration, volume);

  sounding.value = kind === "target" ? "other" : "root";
  if (kind === "both") {
    timers.push(
      window.setTimeout(
        () => {
          sounding.value = "other";
        },
        (duration + gap) * 1000,
      ),
    );
  }
  timers.push(
    window.setTimeout(
      () => {
        sounding.value = null;
      },
      ((kind === "both" ? duration + gap + duration : duration) + 0.05) * 1000,
    ),
  );

  if (kind === "root")
    status.value = `Playing the root, ${noteSpoken(current.root)}`;
  else if (kind === "target") {
    status.value = named
      ? `Playing ${noteSpoken(current.target)}`
      : "Playing the other note";
  } else {
    status.value = named
      ? `Playing ${noteSpoken(current.root)}, then ${noteSpoken(current.target)}`
      : `Playing the root, ${noteSpoken(current.root)}, then the other note`;
  }
}

function hearKey(midi: number) {
  if (!canPlay()) {
    audioError.value = "This browser cannot play sound.";
    return;
  }
  stopNotes();
  clearTimers();
  const current = question.value;
  if (current && midi === current.root) sounding.value = "root";
  else if (current && phase.value === "revealed" && midi === current.target)
    sounding.value = "other";
  else sounding.value = "fret";
  scheduleNote(
    midi,
    audioContext().currentTime + 0.04,
    0.8,
    settings.value.volume,
  );
  timers.push(
    window.setTimeout(() => {
      sounding.value = null;
    }, 850),
  );
  status.value = `Playing ${noteSpoken(midi)}`;
}

function clearPointing() {
  answerAt.value = null;
  touched.value = null;
}

function begin() {
  const next = createBassQuestion(
    settings.value.intervals,
    settings.value.direction,
  );
  if (!next) {
    status.value = "Turn on at least one interval in settings.";
    return;
  }
  clearPointing();
  question.value = next;
  choice.value = null;
  phase.value = "guess";
  play("both");
}

function nextRound() {
  const next = createBassQuestion(
    settings.value.intervals,
    settings.value.direction,
    Math.random,
    question.value,
  );
  if (!next) {
    status.value = "Turn on at least one interval in settings.";
    return;
  }
  clearPointing();
  question.value = next;
  choice.value = null;
  phase.value = "guess";
  play("both");
}

function onPick(midi: number) {
  const current = question.value;
  if (!current) return;
  if (phase.value === "revealed") {
    hearKey(midi);
    return;
  }
  if (phase.value !== "guess") return;

  choice.value = midi;
  phase.value = "revealed";
  const correct = midi === current.target;
  stats.value = {
    heard: stats.value.heard + 1,
    correct: stats.value.correct + (correct ? 1 : 0),
    streak: correct ? stats.value.streak + 1 : 0,
    best: correct
      ? Math.max(stats.value.best, stats.value.streak + 1)
      : stats.value.best,
  };
  timers.push(window.setTimeout(() => play("both"), 280));
}

function onPickPosition(spot: FretPosition) {
  touched.value = spot;
  const played = `Playing ${noteSpoken(spot.midi)}, ${placeLabel(spot)}`;
  if (!question.value || phase.value === "ready") {
    hearKey(spot.midi);
    status.value = played;
    return;
  }
  const replaying = phase.value === "revealed";
  if (phase.value === "guess") answerAt.value = spot;
  onPick(spot.midi);
  if (replaying) status.value = played;
}

function resetScore() {
  stats.value = emptyStats();
}

function onKeydown(event: KeyboardEvent) {
  if (event.code !== "Space" || event.repeat) return;
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (
    target.closest('button, input, textarea, [role="dialog"], [role="slider"]')
  )
    return;
  if (!question.value) return;
  event.preventDefault();
  play("both");
}

onMounted(() => {
  window.addEventListener("keydown", onKeydown);
  compactList?.addEventListener("change", onCompactChange);
});
onUnmounted(() => {
  window.removeEventListener("keydown", onKeydown);
  compactList?.removeEventListener("change", onCompactChange);
  clearTimers();
  stopNotes();
});
</script>

<template>
  <main class="ear" :data-layout="compact ? 'compact' : undefined">
    <header v-if="!compact" class="top">
      <div>
        <p class="eyebrow">Ear training</p>
        <h1>Interval ear</h1>
        <p class="lede">
          The root is named. You find the other note on the bass.
        </p>
      </div>
      <p class="scoreline">
        {{ scoreLine }}<span v-if="stats.best"> · best {{ stats.best }}</span>
      </p>
    </header>

    <div v-if="!compact" class="controls">
      <DirectionControl
        v-model="settings.direction"
        :data-agent-hidden="settingsOpen ? '' : undefined"
      />
      <p class="drill">{{ drill }}</p>
      <SettingsDialog
        v-model="settings"
        @reset-score="resetScore"
        @open-change="settingsOpen = $event"
      />
    </div>

    <section class="card">
      <p v-if="!compact && !question" class="intro">
        You see the root, for example E2. A second note plays. Find it on the
        bass, by string and fret. A fifth above E2 is B2, on the G string at
        fret 4.
      </p>

      <div v-if="!compact" class="score">
        <div class="pitch-card" :data-live="sounding === 'root' || undefined">
          <p class="kicker">Root</p>
          <p class="pitch">{{ rootPitch }}</p>
          <p class="pitch-meta">{{ rootMeta }}</p>
        </div>
        <div class="pitch-card" :data-live="sounding === 'other' || undefined">
          <p class="kicker">Other note</p>
          <p class="pitch">{{ otherPitch }}</p>
          <p class="pitch-meta">{{ otherMeta }}</p>
        </div>
      </div>

      <p v-if="!compact && audioError" class="alert" role="alert">
        {{ audioError }}
      </p>
      <p v-if="compact" class="sr-only" aria-live="polite">{{ status }}</p>
      <p v-else class="status" aria-live="polite">{{ status }}</p>

      <div
        v-if="compact"
        class="practice-bar"
        role="region"
        aria-label="Practice"
      >
        <p
          class="bar-copy"
          :role="audioError && phase !== 'revealed' ? 'alert' : undefined"
          :data-live="sounding ? '' : undefined"
          :data-correct="
            barIsVerdict ? (verdict?.correct ? 'true' : 'false') : undefined
          "
          :data-clamp="barIsVerdict ? 2 : undefined"
        >
          {{ barCopy }}
        </p>
        <p v-if="compactScore" class="bar-score">{{ compactScore }}</p>
        <div class="bar-actions">
          <Button
            v-if="phase === 'ready'"
            class="start"
            data-variant="solid"
            @click="begin"
            >Play</Button
          >
          <Button v-else @click="play('both')">Replay</Button>
          <Button
            v-if="phase === 'revealed'"
            data-variant="solid"
            @click="nextRound"
            >Next</Button
          >
          <SettingsDialog
            v-model="settings"
            icon
            @reset-score="resetScore"
            @open-change="settingsOpen = $event"
          />
        </div>
      </div>

      <div v-if="question && !compact" class="transport-wrap">
        <Toolbar class="transport" aria-label="Playback">
          <ToolbarButton @click="play('root')">
            <Play aria-hidden="true" />
            Root
          </ToolbarButton>
          <ToolbarSeparator />
          <ToolbarButton @click="play('both')">
            <AudioLines aria-hidden="true" />
            Both
          </ToolbarButton>
          <ToolbarSeparator />
          <ToolbarButton @click="play('target')">
            <Play aria-hidden="true" />
            Other
          </ToolbarButton>
        </Toolbar>
      </div>

      <div v-else-if="!compact" class="ready-actions">
        <Button class="start" data-variant="solid" @click="begin"
          >Play the first note</Button
        >
      </div>

      <Neck
        :root="question?.root ?? null"
        :target="phase === 'revealed' ? (question?.target ?? null) : null"
        :choice="choice"
        :answer-at="answerAt"
        :touched="touched"
        :sounding="sounding"
        :compact="compact"
        :label="neckLabel"
        @pick="onPickPosition"
      />
      <p v-if="!compact" class="hint">
        G is the top string. 0 is open. Orange is the root. The same tone sits
        on more than one string. Space replays both notes.
        <span class="swipe"
          >Scroll sideways if the neck runs off the screen.</span
        >
      </p>

      <div
        v-if="!compact && verdict"
        class="verdict"
        :data-correct="verdict.correct"
      >
        <p>{{ verdict.text }}</p>
        <Button data-variant="solid" @click="nextRound">Next note</Button>
      </div>
    </section>
  </main>
</template>
