import { ref } from 'vue';
import { api } from 'boot/axios';
import type { LinkInput, LinkTopic, SharedLink } from 'src/components/models';
import { apiError } from './apiError';

export type Result = { ok: true } | { ok: false; status: number; message: string };

const links = ref<SharedLink[]>([]);
const topics = ref<string[]>([]);
const loading = ref(true);
const loadError = ref('');

function rememberTopics(names: LinkTopic[]) {
  const known = new Set(topics.value);
  for (const { name } of names) known.add(name);
  topics.value = [...known].sort((a, b) => a.localeCompare(b));
}

export function useLinks() {
  async function load() {
    loading.value = true;
    loadError.value = '';
    try {
      const [linkResponse, topicResponse] = await Promise.all([
        api.get<{ links: SharedLink[] }>('/links'),
        api.get<{ topics: LinkTopic[] }>('/topics'),
      ]);
      links.value = linkResponse.data.links;
      topics.value = [];
      rememberTopics(topicResponse.data.topics);
    } catch (error) {
      loadError.value = apiError(error, 'The links could not be loaded.').message;
    } finally {
      loading.value = false;
    }
  }

  /** Creates a link, or updates the one with the given id. */
  async function saveLink(input: LinkInput, id?: string): Promise<Result> {
    try {
      if (id) {
        const response = await api.put<{ link: SharedLink }>(`/links/${id}`, input);
        links.value = links.value.map((link) => (link.id === id ? response.data.link : link));
        rememberTopics(response.data.link.topics);
      } else {
        const response = await api.post<{ link: SharedLink }>('/links', input);
        links.value = [response.data.link, ...links.value];
        rememberTopics(response.data.link.topics);
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, ...apiError(error, 'The link could not be saved. Try again.') };
    }
  }

  async function removeLink(id: string): Promise<Result> {
    try {
      await api.delete(`/links/${id}`);
      links.value = links.value.filter((link) => link.id !== id);
      return { ok: true };
    } catch (error) {
      return { ok: false, ...apiError(error, 'The link could not be deleted. Try again.') };
    }
  }

  /** The page's own title, or '' when it cannot be read. */
  async function fetchTitle(url: string): Promise<string> {
    try {
      const response = await api.get<{ title: string }>('/links/preview', { params: { url } });
      return response.data.title;
    } catch {
      return '';
    }
  }

  return { links, topics, loading, loadError, load, saveLink, removeLink, fetchTitle };
}
