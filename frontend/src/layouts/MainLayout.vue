<template>
  <q-layout view="hHh lpr fff">
    <q-header class="site-header">
      <q-toolbar class="site-toolbar">
        <a class="brand" href="#/">Krushn's Links</a>
        <q-space />
        <template v-if="checked">
          <template v-if="user">
            <q-btn unelevated no-caps color="primary" icon="add" label="Add link" @click="openEditor()" />
            <q-btn flat round icon="more_vert" aria-label="Account" class="q-ml-xs">
              <q-menu auto-close anchor="bottom right" self="top right">
                <q-list style="min-width: 160px">
                  <q-item-label header>Signed in as {{ user.username }}</q-item-label>
                  <q-item clickable @click="signOut">
                    <q-item-section avatar><q-icon name="logout" /></q-item-section>
                    <q-item-section>Sign out</q-item-section>
                  </q-item>
                </q-list>
              </q-menu>
            </q-btn>
          </template>
          <q-btn v-else flat no-caps label="Sign in" class="sign-in-btn" @click="requestSignIn()" />
        </template>
      </q-toolbar>
    </q-header>

    <q-page-container>
      <router-view />
    </q-page-container>

    <SignInDialog />
    <LinkFormDialog />
  </q-layout>
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import { useQuasar } from 'quasar';
import SignInDialog from 'src/components/SignInDialog.vue';
import LinkFormDialog from 'src/components/LinkFormDialog.vue';
import { useAuth } from 'src/composables/useAuth';
import { useUi } from 'src/composables/useUi';

const $q = useQuasar();
const { user, checked, fetchUser, logout } = useAuth();
const { openEditor, requestSignIn } = useUi();

onMounted(() => {
  void fetchUser();
});

async function signOut() {
  const ok = await logout();
  $q.notify(ok ? { message: 'Signed out' } : { message: 'Could not sign out. Try again.', color: 'negative' });
}
</script>
