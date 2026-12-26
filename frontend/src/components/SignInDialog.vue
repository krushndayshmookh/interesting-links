<template>
  <q-dialog v-model="signInOpen" @hide="reset">
    <q-card class="dialog-card">
      <q-form @submit="submit">
        <q-card-section class="q-pb-none">
          <h2 class="dialog-title">Sign in</h2>
          <p class="dialog-sub">Only needed to add or change links. Reading is open to everyone.</p>
        </q-card-section>
        <q-card-section v-if="problem" class="q-pb-none">
          <div class="text-negative" role="alert">{{ problem }}</div>
        </q-card-section>
        <q-card-section v-if="central">
          <q-btn
            unelevated
            no-caps
            color="primary"
            class="full-width"
            label="Sign in"
            :loading="leaving"
            @click="goCentral"
          />
          <q-btn
            v-if="!usePassword"
            flat
            no-caps
            class="full-width q-mt-sm"
            label="Use the password"
            @click="usePassword = true"
          />
        </q-card-section>
        <q-card-section v-if="usePassword">
          <!-- Lets password managers file the password under a name. -->
          <input
            type="text"
            name="username"
            autocomplete="username"
            value="krushn"
            class="visually-hidden"
            tabindex="-1"
            aria-hidden="true"
            readonly
          />
          <q-input
            v-model="password"
            :type="show ? 'text' : 'password'"
            label="Password"
            name="password"
            autocomplete="current-password"
            autocapitalize="off"
            spellcheck="false"
            outlined
            autofocus
            no-error-icon
            :error="error !== ''"
            :error-message="error"
            :disable="busy"
            @update:model-value="error = ''"
          >
            <template #append>
              <q-btn
                flat
                round
                dense
                :icon="show ? 'visibility_off' : 'visibility'"
                :aria-label="show ? 'Hide password' : 'Show password'"
                @click="show = !show"
              />
            </template>
          </q-input>
        </q-card-section>
        <q-card-actions align="right" class="dialog-actions">
          <q-btn v-close-popup flat no-caps label="Cancel" :disable="busy" />
          <q-btn
            v-if="usePassword"
            :flat="central"
            :unelevated="!central"
            no-caps
            color="primary"
            label="Sign in with the password"
            type="submit"
            :loading="busy"
          />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { api } from 'boot/axios';
import { useAuth } from 'src/composables/useAuth';
import { useUi } from 'src/composables/useUi';

const { login } = useAuth();
const { signInOpen, returnTo, signedIn } = useUi();

const password = ref('');
const show = ref(false);
const busy = ref(false);
const error = ref('');

// Central sign-in leaves the page; it comes back with ?signin=... only when it did not work.
const central = ref(true);
const usePassword = ref(false);
const leaving = ref(false);
const problem = ref('');
const problems: Record<string, string> = {
  denied: 'Your account cannot add links here.',
  expired: 'Signing in took too long. Please try again.',
  failed: 'Signing in did not work. Please try again.',
  unavailable: 'The login server is not answering. Use the password for now.',
};

function goCentral() {
  leaving.value = true;
  window.location.assign('/api/auth/login?next=' + encodeURIComponent(returnTo.value));
}

onMounted(() => {
  const result = problems[new URLSearchParams(window.location.search).get('signin') ?? ''];
  if (result) {
    window.history.replaceState(null, '', window.location.pathname + window.location.hash);
    problem.value = result;
    signInOpen.value = true;
  }
  api
    .get<{ central: boolean }>('/auth/status')
    .then((response) => {
      central.value = response.data.central;
      if (!central.value) usePassword.value = true;
    })
    .catch(() => {});
});

async function submit() {
  if (!usePassword.value) return;
  if (password.value === '') {
    error.value = 'Enter the password.';
    return;
  }
  busy.value = true;
  const message = await login(password.value);
  busy.value = false;
  if (message) {
    error.value = message;
    return;
  }
  signedIn();
}

function reset() {
  password.value = '';
  show.value = false;
  error.value = '';
  problem.value = '';
  usePassword.value = !central.value;
}
</script>
