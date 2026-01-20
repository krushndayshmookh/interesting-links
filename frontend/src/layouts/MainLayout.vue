<template>
  <q-layout view="lHh Lpr lFf">
    <q-header elevated>
      <q-toolbar>
        <q-toolbar-title> Krushn's Interesting Links </q-toolbar-title>

        <q-space />

        <div v-if="auth.loading.value">
          <q-spinner color="white" size="sm" />
        </div>
        <div v-else-if="auth.isAuthenticated()">
          <q-btn flat round dense icon="person">
            <q-menu>
              <q-list style="min-width: 200px">
                <q-item>
                  <q-item-section avatar>
                    <q-avatar v-if="auth.user.value?.avatarUrl">
                      <img :src="auth.user.value.avatarUrl" />
                    </q-avatar>
                    <q-avatar v-else color="primary" text-color="white" icon="person" />
                  </q-item-section>
                  <q-item-section>
                    <q-item-label>{{ auth.user.value?.username }}</q-item-label>
                  </q-item-section>
                </q-item>
                <q-separator />
                <q-item clickable v-close-popup @click="auth.logout">
                  <q-item-section>Logout</q-item-section>
                </q-item>
              </q-list>
            </q-menu>
          </q-btn>
        </div>
        <div v-else>
          <q-btn flat label="Sign in with GitHub" @click="auth.loginWithGitHub" />
        </div>
      </q-toolbar>
    </q-header>

    <q-page-container>
      <router-view />
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import { useAuth } from 'src/composables/useAuth';

const auth = useAuth();

onMounted(async () => {
  await auth.fetchUser();
});
</script>
