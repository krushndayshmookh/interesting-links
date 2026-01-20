<template>
  <q-page class="row justify-evenly">
    <div class="column q-pa-md" style="max-width: 800px; width: 100%">
      <p>
        This is a collection of interesting links curated by Krushn. Feel free to explore and add
        your own!
      </p>

      <!-- Add Link Card (only for authenticated users) -->
      <q-card v-if="auth.isAuthenticated()" class="q-mb-md" bordered>
        <q-card-section>
          <div class="text-h6">Add a New Link</div>
        </q-card-section>
        <q-card-section>
          <q-form @submit="handleSubmit">
            <q-input
              v-model="newLink.url"
              label="URL *"
              type="url"
              outlined
              dense
              class="q-mb-md"
              :rules="[(v) => !!v || 'URL is required']"
            />
            <q-input
              v-model="newLink.title"
              label="Title *"
              outlined
              dense
              class="q-mb-md"
              :rules="[(v) => !!v || 'Title is required']"
            />
            <q-input
              v-model="newLink.description"
              label="Description (optional)"
              outlined
              dense
              type="textarea"
              rows="2"
              class="q-mb-md"
            />
            <div class="q-mb-md">
              <div class="text-caption q-mb-sm">Topics *</div>
              <q-option-group
                v-model="newLink.selectedTopics"
                :options="topicOptions"
                type="checkbox"
                dense
              />
            </div>
            <q-btn
              type="submit"
              color="primary"
              label="Add Link"
              :loading="submitting"
              :disable="!newLink.url || !newLink.title || newLink.selectedTopics.length === 0"
            />
          </q-form>
        </q-card-section>
      </q-card>

      <!-- Filter Topics -->
      <div class="q-mb-md" v-if="links.topics.value.length > 0">
        <div class="text-subtitle2 q-mb-sm">Filter by Topic:</div>
        <q-btn-toggle
          v-model="selectedTopicFilter"
          toggle-color="primary"
          :options="[
            { label: 'All', value: null },
            ...links.topics.value.map((t) => ({ label: t.name, value: t._id })),
          ]"
          @update:model-value="links.setTopicFilter(selectedTopicFilter)"
        />
      </div>

      <!-- Loading State -->
      <div v-if="links.loading.value" class="text-center q-pa-md">
        <q-spinner color="primary" size="xl" />
      </div>

      <!-- Links List -->
      <div v-else-if="links.links.value.length > 0">
        <div v-for="link in links.links.value" :key="link._id" class="q-mb-md">
          <q-card>
            <q-card-section>
              <div class="text-h6">
                <a :href="link.url" target="_blank" rel="noopener">{{ link.title }}</a>
              </div>
              <div v-if="link.description" class="text-subtitle2 q-mt-sm">
                {{ link.description }}
              </div>
              <div class="q-mt-sm">
                <q-chip
                  v-for="topic in link.topics"
                  :key="topic._id"
                  class="q-mr-sm"
                  color="primary"
                  text-color="white"
                  size="sm"
                >
                  {{ topic.name }}
                </q-chip>
              </div>
              <div class="text-caption text-grey q-mt-sm">
                Posted by {{ typeof link.user === 'string' ? link.user : link.user?.username }} •
                {{ formatDate(link.createdAt) }}
              </div>
            </q-card-section>
          </q-card>
        </div>
      </div>

      <!-- Empty State -->
      <div v-else class="text-center q-pa-lg text-grey">
        <q-icon name="link_off" size="xl" class="q-mb-md" />
        <div class="text-h6">No links yet</div>
        <div v-if="auth.isAuthenticated()" class="text-subtitle2">Be the first to add one!</div>
      </div>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useAuth } from 'src/composables/useAuth';
import { useLinks } from 'src/composables/useLinks';
import type { LinkTopic } from 'src/components/models';
import { Notify } from 'quasar';

const auth = useAuth();
const links = useLinks();

const selectedTopicFilter = ref<string | null>(null);
const submitting = ref(false);

const newLink = ref({
  url: '',
  title: '',
  description: '',
  selectedTopics: [] as string[],
});

const topicOptions = computed(() =>
  links.topics.value.map((t) => ({
    label: t.name,
    value: t._id,
  }))
);

onMounted(async () => {
  await links.fetchTopics();
  await links.fetchLinks();
});

async function handleSubmit() {
  submitting.value = true;
  try {
    const selectedTopicObjects: LinkTopic[] = links.topics.value.filter((t) =>
      newLink.value.selectedTopics.includes(t._id)
    );

    const success = await links.createLink({
      url: newLink.value.url,
      title: newLink.value.title,
      description: newLink.value.description || '',
      topics: selectedTopicObjects,
    });

    if (success) {
      Notify.create({
        type: 'positive',
        message: 'Link added successfully!',
      });
      // Reset form
      newLink.value = {
        url: '',
        title: '',
        description: '',
        selectedTopics: [],
      };
    } else {
      Notify.create({
        type: 'negative',
        message: 'Failed to add link. Please try again.',
      });
    }
  } finally {
    submitting.value = false;
  }
}

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins} min ago`;
  if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
  if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  return date.toLocaleDateString();
}
</script>
