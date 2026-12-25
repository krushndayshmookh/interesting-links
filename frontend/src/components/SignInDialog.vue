<template>
  <q-dialog v-model="signInOpen" @hide="reset">
    <q-card class="dialog-card">
      <q-form @submit="submit">
        <q-card-section class="q-pb-none">
          <h2 class="dialog-title">Sign in</h2>
          <p class="dialog-sub">Only needed to add or change links. Reading is open to everyone.</p>
        </q-card-section>
        <q-card-section>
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
          <q-btn unelevated no-caps color="primary" label="Sign in" type="submit" :loading="busy" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useAuth } from 'src/composables/useAuth';
import { useUi } from 'src/composables/useUi';

const { login } = useAuth();
const { signInOpen, signedIn } = useUi();

const password = ref('');
const show = ref(false);
const busy = ref(false);
const error = ref('');

async function submit() {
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
}
</script>
