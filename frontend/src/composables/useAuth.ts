import { ref } from 'vue';
import { api } from 'boot/axios';
import type { User } from 'src/components/models';
import { apiError } from './apiError';

const user = ref<User | null>(null);
const checked = ref(false);
let pending: Promise<void> | null = null;

export function useAuth() {
  /** Asks the server who is signed in. Safe to call many times: one request is shared. */
  function fetchUser(): Promise<void> {
    pending ??= api
      .get<{ user: User | null }>('/auth/me')
      .then((response) => {
        user.value = response.data.user;
      })
      .catch(() => {
        user.value = null;
      })
      .finally(() => {
        checked.value = true;
      });
    return pending;
  }

  /** Returns null on success, or a message to show. */
  async function login(password: string): Promise<string | null> {
    try {
      const response = await api.post<{ user: User }>('/auth/login', { password });
      user.value = response.data.user;
      return null;
    } catch (error) {
      return apiError(error, 'Could not sign in. Try again.').message;
    }
  }

  async function logout(): Promise<boolean> {
    try {
      await api.post('/auth/logout');
      user.value = null;
      return true;
    } catch {
      return false;
    }
  }

  return { user, checked, fetchUser, login, logout };
}
