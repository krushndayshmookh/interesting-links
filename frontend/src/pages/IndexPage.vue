<template>
  <q-page class="row justify-evenly">
    <div class="column q-pa-md" style="max-width: 600px">
    <p>
        This is a collection of interesting links curated by Krushn. Feel free to explore and add
        your own!
      </p>

      <div v-for="link in sharedLinks" :key="link.id" class="q-mb-md">
        <q-card>
          <q-card-section>
            <div class="text-h6">
              <a :href="link.url" target="_blank" rel="noopener">{{ link.title }}</a>
            </div>
            <div class="text-subtitle2">{{ link.description }}</div>
            <div class="q-mt-sm">
              <q-chip
                v-for="tag in link.tags"
                :key="tag.id"
                class="q-mr-sm"
                color="primary"
                text-color="white"
                size="sm"
              >
                {{ tag.name }}
              </q-chip>
            </div>
          </q-card-section>
        </q-card>
      </div>

      <div class="q-mt-lg">
        <h2>Available Tags</h2>
        <div>
          <q-chip
            v-for="tag in linkTags"
            :key="tag.id"
            class="q-mr-sm q-mb-sm"
            color="secondary"
            text-color="white"
            size="sm"
          >
            {{ tag.name }}
          </q-chip>
        </div>
      </div>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import type { SharedLink, LinkTag } from 'components/models';

const sharedLinks = ref<SharedLink[]>([
  {
    id: '1',
    url: 'https://example.com',
    description: 'An example link',
    title: 'Example',
    tags: [
      { id: 'a', name: 'sample' },
      { id: 'b', name: 'test' },
    ],
    createdAt: '2024-06-01T12:00:00Z',
  },
]);
const linkTags = ref<LinkTag[]>([
  { id: 'a', name: 'sample' },
  { id: 'b', name: 'test' },
]);
</script>
