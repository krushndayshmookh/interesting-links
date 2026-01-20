import { ref } from 'vue';
import { api } from 'boot/axios';
import type { SharedLink, LinkTopic } from 'src/components/models';

const links = ref<SharedLink[]>([]);
const topics = ref<LinkTopic[]>([]);
const loading = ref(false);
const selectedTopicId = ref<string | null>(null);
const selectedUserId = ref<string | null>(null);

export function useLinks() {
  async function fetchTopics() {
    try {
      const response = await api.get<{ topics: LinkTopic[] }>('/topics');
      topics.value = response.data.topics;
    } catch (error) {
      console.error('Failed to fetch topics:', error);
    }
  }

  async function fetchLinks() {
    loading.value = true;
    try {
      const params: Record<string, string> = {};
      if (selectedTopicId.value) params.topicId = selectedTopicId.value;
      if (selectedUserId.value) params.userId = selectedUserId.value;

      const response = await api.get<{ links: SharedLink[] }>('/links', { params });
      links.value = response.data.links;
    } catch (error) {
      console.error('Failed to fetch links:', error);
    } finally {
      loading.value = false;
    }
  }

  async function createLink(linkData: {
    url: string;
    title: string;
    description?: string;
    topics: LinkTopic[];
  }) {
    try {
      const response = await api.post<{ link: SharedLink }>('/links', linkData);
      links.value.unshift(response.data.link);
      return true;
    } catch (error) {
      console.error('Failed to create link:', error);
      return false;
    }
  }

  async function setTopicFilter(topicId: string | null) {
    selectedTopicId.value = topicId;
    await fetchLinks();
  }

  async function setUserFilter(userId: string | null) {
    selectedUserId.value = userId;
    await fetchLinks();
  }

  return {
    links,
    topics,
    loading,
    selectedTopicId,
    selectedUserId,
    fetchTopics,
    fetchLinks,
    createLink,
    setTopicFilter,
    setUserFilter,
  };
}
