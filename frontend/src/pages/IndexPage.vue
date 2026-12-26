<template>
  <q-page class="page">
    <div class="page__column">
      <header class="intro">
        <h1 class="intro__title">Links worth keeping</h1>
        <p class="intro__lead">Articles, tools and talks Krushn keeps coming back to.</p>
      </header>

      <!-- Loading -->
      <div v-if="loading" class="link-list" aria-busy="true" aria-label="Loading links">
        <div v-for="n in 5" :key="n" class="link-row">
          <div class="link-row__main">
            <q-skeleton type="text" width="70%" height="28px" />
            <q-skeleton type="text" width="35%" />
            <q-skeleton type="text" width="90%" />
          </div>
        </div>
      </div>

      <!-- Could not load -->
      <div v-else-if="loadError" class="state" role="alert">
        <q-icon name="cloud_off" size="40px" aria-hidden="true" />
        <h2 class="state__title">The links didn't load</h2>
        <p class="state__text">{{ loadError }}</p>
        <q-btn unelevated no-caps color="primary" icon="refresh" label="Try again" @click="load" />
      </div>

      <!-- Nothing saved yet -->
      <div v-else-if="links.length === 0" class="state">
        <q-icon name="bookmark_border" size="40px" aria-hidden="true" />
        <h2 class="state__title">No links yet</h2>
        <template v-if="user">
          <p class="state__text">Paste a web address and the title fills itself in.</p>
          <q-btn unelevated no-caps color="primary" icon="add" label="Add your first link" @click="openEditor()" />
        </template>
        <p v-else class="state__text">Krushn hasn't saved anything here yet. Check back soon.</p>
      </div>

      <template v-else>
        <div class="controls">
          <q-input
            ref="searchInput"
            v-model="query"
            type="search"
            placeholder="Search titles, notes and sites"
            aria-label="Search links"
            class="controls__search"
            outlined
            dense
            clearable
            clear-icon="close"
          >
            <template #prepend><q-icon name="search" aria-hidden="true" /></template>
            <template v-if="!query && $q.screen.gt.sm" #append><kbd class="kbd" title="Press / to search">/</kbd></template>
          </q-input>

          <div v-if="topicCounts.length > 0" class="topic-bar" role="group" aria-label="Filter by topic">
            <button type="button" class="topic-pill" :aria-pressed="activeTopic === null" @click="activeTopic = null">
              All <span class="topic-pill__count">{{ links.length }}</span>
            </button>
            <button
              v-for="topic in topicCounts"
              :key="topic.name"
              type="button"
              class="topic-pill"
              :aria-pressed="activeTopic === topic.name"
              @click="toggleTopic(topic.name)"
            >
              {{ topic.name }} <span class="topic-pill__count">{{ topic.count }}</span>
            </button>
          </div>
        </div>

        <p class="result-count" aria-live="polite">
          <template v-if="isFiltering">{{ filtered.length }} of {{ links.length }} links</template>
          <template v-else>{{ links.length }} {{ links.length === 1 ? 'link' : 'links' }}, newest first</template>
        </p>

        <!-- Filters match nothing -->
        <div v-if="filtered.length === 0" class="state">
          <q-icon name="search_off" size="40px" aria-hidden="true" />
          <h2 class="state__title">Nothing matches</h2>
          <p class="state__text">{{ noMatchText }}</p>
          <q-btn outline no-caps color="primary" label="Show all links" @click="clearFilters" />
        </div>

        <ul v-else class="link-list">
          <li v-for="link in filtered" :key="link.id" class="link-row">
            <article class="link-row__main">
              <h2 class="link-row__title">
                <a :href="link.url" target="_blank" rel="noopener noreferrer">{{ link.title }}</a>
              </h2>
              <p class="link-row__meta">
                <span class="link-row__domain">{{ domainOf(link.url) }}</span>
                <span aria-hidden="true"> · </span>
                <time :datetime="link.createdAt" :title="fullDate(link.createdAt)">{{ shortDate(link.createdAt) }}</time>
              </p>
              <p v-if="link.description" class="link-row__note">{{ link.description }}</p>
              <div v-if="link.topics.length > 0" class="link-row__topics">
                <button
                  v-for="topic in link.topics"
                  :key="topic.name"
                  type="button"
                  class="topic-tag"
                  :aria-label="`Show only ${topic.name} links`"
                  @click="showTopic(topic.name)"
                >
                  {{ topic.name }}
                </button>
              </div>
            </article>
            <div v-if="user" class="link-row__actions">
              <q-btn flat round icon="more_vert" :aria-label="`Edit or delete ${link.title}`">
                <q-menu auto-close anchor="bottom right" self="top right">
                  <q-list style="min-width: 160px">
                    <q-item clickable @click="openEditor(link)">
                      <q-item-section avatar><q-icon name="edit" /></q-item-section>
                      <q-item-section>Edit</q-item-section>
                    </q-item>
                    <q-item clickable @click="confirmDelete(link)">
                      <q-item-section avatar><q-icon name="delete_outline" /></q-item-section>
                      <q-item-section>Delete</q-item-section>
                    </q-item>
                  </q-list>
                </q-menu>
              </q-btn>
            </div>
          </li>
        </ul>
      </template>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useQuasar, type QInput } from 'quasar';
import { useAuth } from 'src/composables/useAuth';
import { useLinks } from 'src/composables/useLinks';
import { useUi } from 'src/composables/useUi';
import type { SharedLink } from 'src/components/models';

const $q = useQuasar();
const route = useRoute();
const router = useRouter();
const { user, fetchUser } = useAuth();
const { links, loading, loadError, load, removeLink } = useLinks();
const { openEditor, requestSignIn } = useUi();

const searchInput = ref<QInput | null>(null);
const query = ref<string | null>(typeof route.query.q === 'string' ? route.query.q : '');
const activeTopic = ref<string | null>(typeof route.query.topic === 'string' ? route.query.topic : null);

const words = computed(() => (query.value ?? '').toLowerCase().split(/\s+/).filter(Boolean));
const isFiltering = computed(() => words.value.length > 0 || activeTopic.value !== null);

const topicCounts = computed(() => {
  const counts = new Map<string, number>();
  for (const link of links.value) {
    for (const topic of link.topics) counts.set(topic.name, (counts.get(topic.name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name, count]) => ({ name, count }));
});

const filtered = computed(() =>
  links.value.filter((link) => {
    if (activeTopic.value !== null && !link.topics.some((topic) => topic.name === activeTopic.value)) return false;
    if (words.value.length === 0) return true;
    const haystack = [link.title, link.description, link.url, ...link.topics.map((topic) => topic.name)]
      .join(' ')
      .toLowerCase();
    return words.value.every((word) => haystack.includes(word));
  }),
);

const noMatchText = computed(() => {
  const text = (query.value ?? '').trim();
  if (text !== '' && activeTopic.value !== null) return `No ${activeTopic.value} links mention “${text}”.`;
  if (text !== '') return `No links mention “${text}”. Try a shorter word.`;
  return `No links are filed under ${activeTopic.value ?? 'that topic'} any more.`;
});

// Keep the filters in the address, so a filtered view can be shared or bookmarked.
watch([query, activeTopic], () => {
  const next: Record<string, string> = {};
  const text = (query.value ?? '').trim();
  if (text !== '') next.q = text;
  if (activeTopic.value !== null) next.topic = activeTopic.value;
  void router.replace({ query: next });
});

function toggleTopic(name: string) {
  activeTopic.value = activeTopic.value === name ? null : name;
}

function showTopic(name: string) {
  activeTopic.value = name;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function clearFilters() {
  query.value = '';
  activeTopic.value = null;
}

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

const dayMs = 24 * 60 * 60 * 1000;

function shortDate(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const daysAgo = Math.ceil((startOfToday - date.getTime()) / dayMs);
  if (daysAgo <= 0) return 'Today';
  if (daysAgo === 1) return 'Yesterday';
  if (daysAgo < 7) return `${daysAgo} days ago`;
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
}

function fullDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
}

function confirmDelete(link: SharedLink) {
  $q.dialog({
    title: 'Delete this link?',
    message: `“${link.title}” will be removed from the list. This can't be undone.`,
    cancel: { label: 'Keep it', flat: true, noCaps: true },
    ok: { label: 'Delete link', color: 'negative', unelevated: true, noCaps: true },
    focus: 'cancel',
  }).onOk(() => {
    void removeLink(link.id).then((result) => {
      if (result.ok) {
        $q.notify({ message: 'Link deleted' });
      } else if (result.status === 401) {
        user.value = null;
        requestSignIn();
      } else {
        $q.notify({ message: result.message, color: 'negative' });
      }
    });
  });
}

// "/" jumps to search, like most reading sites.
function onKey(event: KeyboardEvent) {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
  const target = event.target as HTMLElement | null;
  if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
  if (document.querySelector('.q-dialog')) return;
  if (!searchInput.value) return;
  event.preventDefault();
  searchInput.value.focus();
}

// Shared to the app from a phone's share sheet (see manifest share_target), or opened
// as /?url=...: start adding that link.
function takeSharedLink() {
  const params = new URLSearchParams(window.location.search);
  const title = params.get('title') ?? '';
  const url = [params.get('url'), params.get('text'), title]
    .map((value) => /https?:\/\/\S+/.exec(value ?? '')?.[0])
    .find((value) => value !== undefined);
  if (!url) return;
  const here = window.location.pathname + window.location.search;
  window.history.replaceState(null, '', window.location.pathname + window.location.hash);
  const start = () => openEditor(null, { url, title: /^https?:\/\//.test(title.trim()) ? '' : title.trim() });
  void fetchUser().then(() => {
    if (user.value) start();
    else requestSignIn(start, here);
  });
}

onMounted(() => {
  window.addEventListener('keydown', onKey);
  void load();
  takeSharedLink();
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey);
});
</script>
