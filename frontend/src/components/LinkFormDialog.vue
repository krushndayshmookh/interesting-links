<template>
  <q-dialog
    v-model="editorOpen"
    no-backdrop-dismiss
    :maximized="$q.screen.lt.sm"
    @before-show="init"
    @hide="cancelLookup"
  >
    <q-card class="dialog-card dialog-card--wide">
      <q-form class="link-form" @submit="submit">
        <q-card-section class="row items-center no-wrap q-pb-sm">
          <h2 class="dialog-title">{{ editing ? 'Edit link' : 'Add a link' }}</h2>
          <q-space />
          <q-btn v-close-popup flat round icon="close" aria-label="Close without saving" />
        </q-card-section>

        <q-card-section class="link-form__fields">
          <div v-if="error" class="form-error" role="alert">
            <q-icon name="error_outline" size="20px" aria-hidden="true" />
            <span>{{ error }}</span>
          </div>

          <q-input
            ref="urlField"
            v-model="form.url"
            label="Web address"
            type="url"
            inputmode="url"
            placeholder="Paste a link"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            outlined
            autofocus
            lazy-rules
            no-error-icon
            :rules="[urlRule]"
            :hint="lookupNote"
          />

          <q-input
            ref="titleField"
            v-model="form.title"
            label="Title"
            maxlength="200"
            outlined
            lazy-rules
            no-error-icon
            :loading="lookingUp"
            :rules="[titleRule]"
            :hint="lookingUp ? 'Reading the title from the page…' : undefined"
            @update:model-value="titleEdited = true"
          />

          <q-input
            v-model="form.description"
            label="Why it's worth a click (optional)"
            type="textarea"
            maxlength="500"
            autogrow
            outlined
            counter
          />

          <q-select
            v-model="form.topics"
            label="Topics (optional)"
            hint="Pick from the list, or type a new one and press Enter"
            :options="topicOptions"
            max-values="8"
            input-debounce="0"
            new-value-mode="add-unique"
            outlined
            multiple
            use-chips
            use-input
            @filter="filterTopics"
          />
        </q-card-section>

        <q-card-actions align="right" class="dialog-actions">
          <q-btn v-close-popup flat no-caps label="Cancel" :disable="busy" />
          <q-btn
            unelevated
            no-caps
            color="primary"
            type="submit"
            :label="editing ? 'Save changes' : 'Save link'"
            :loading="busy"
          />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { useQuasar, type QInput } from 'quasar';
import { useAuth } from 'src/composables/useAuth';
import { useLinks } from 'src/composables/useLinks';
import { useUi } from 'src/composables/useUi';

const $q = useQuasar();
const { user } = useAuth();
const { topics, saveLink, fetchTitle } = useLinks();
const { editorOpen, editing, prefill, requestSignIn } = useUi();

const form = reactive({ url: '', title: '', description: '', topics: [] as string[] });
const topicOptions = ref<string[]>([]);
const busy = ref(false);
const error = ref('');
const lookingUp = ref(false);
const lookupNote = ref<string | undefined>(undefined);
const titleEdited = ref(false);
const urlField = ref<QInput | null>(null);
const titleField = ref<QInput | null>(null);

let lookupTimer: ReturnType<typeof setTimeout> | null = null;
let lookupSeq = 0;
let lastLookedUp = '';

/** Accepts "example.com/page" as well as full addresses. Null when it is not a web address. */
function normaliseUrl(value: string): string | null {
  let text = value.trim();
  if (text === '') return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) text = `https://${text}`;
  try {
    const url = new URL(text);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname.includes('.')) return null;
    return url.href;
  } catch {
    return null;
  }
}

function urlRule(value: string) {
  return normaliseUrl(value ?? '') !== null || 'Paste a web address, like https://example.com/article';
}

function titleRule(value: string) {
  return (value ?? '').trim() !== '' || (lookingUp.value ? 'Reading the title…' : 'Give the link a title');
}

function init() {
  const link = editing.value;
  form.url = link?.url ?? prefill.value?.url ?? '';
  form.title = link?.title ?? prefill.value?.title ?? '';
  form.description = link?.description ?? '';
  form.topics = link ? link.topics.map((topic) => topic.name) : [];
  topicOptions.value = topics.value;
  error.value = '';
  busy.value = false;
  titleEdited.value = form.title !== '';
  lookupNote.value = undefined;
  lastLookedUp = '';
}

function cancelLookup() {
  if (lookupTimer) clearTimeout(lookupTimer);
  lookupTimer = null;
  lookupSeq += 1;
  lookingUp.value = false;
}

async function lookUp(url: string) {
  lastLookedUp = url;
  lookupSeq += 1;
  const mine = lookupSeq;
  lookingUp.value = true;
  lookupNote.value = undefined;
  const title = await fetchTitle(url);
  if (mine !== lookupSeq) return;
  lookingUp.value = false;
  if (title !== '') {
    if (!titleEdited.value || form.title.trim() === '') {
      form.title = title;
      titleField.value?.resetValidation();
    }
  } else if (form.title.trim() === '') {
    lookupNote.value = "Couldn't read the title from that page. Type one below.";
  }
}

// Pasting an address is most of the job: the title is read from the page.
watch(
  () => form.url,
  (value) => {
    if (lookupTimer) clearTimeout(lookupTimer);
    const url = normaliseUrl(value ?? '');
    // A complaint about the address goes away as soon as the address is fine.
    if (url) urlField.value?.resetValidation();
    if (!editorOpen.value || editing.value) return;
    if (!url || url === lastLookedUp) return;
    lookupTimer = setTimeout(() => {
      void lookUp(url);
    }, 400);
  },
);

function filterTopics(value: string, update: (callback: () => void) => void) {
  update(() => {
    const needle = value.trim().toLowerCase();
    topicOptions.value = topics.value.filter((name) => name.toLowerCase().includes(needle));
  });
}

async function submit() {
  const url = normaliseUrl(form.url);
  if (!url) return;
  const wasEditing = editing.value;
  busy.value = true;
  error.value = '';
  const result = await saveLink(
    {
      url,
      title: form.title.trim(),
      description: (form.description ?? '').trim(),
      topics: form.topics.map((name) => ({ name: name.trim() })).filter((topic) => topic.name !== ''),
    },
    wasEditing?.id,
  );
  busy.value = false;
  if (result.ok) {
    editorOpen.value = false;
    $q.notify({ message: wasEditing ? 'Changes saved' : 'Link added', icon: 'check' });
    return;
  }
  if (result.status === 401) {
    user.value = null;
    error.value = 'You were signed out. Sign in again, then save.';
    requestSignIn();
    return;
  }
  error.value = result.message;
}
</script>
