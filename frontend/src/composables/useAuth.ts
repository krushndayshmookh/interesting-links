import { ref } from 'vue';
import { api } from 'boot/axios';
import type { User } from 'src/components/models';

const user = ref<User>(null);
const loading = ref(false);

export function useAuth() {
  const isAuthenticated = () => user.value !== null;

  async function fetchUser() {
    loading.value = true;
    try {
      const response = await api.get<{ user: User }>('/auth/me');
      user.value = response.data.user;
    } catch (error) {
      console.error('Failed to fetch user:', error);
      user.value = null;
    } finally {
      loading.value = false;
    }
  }

  async function logout() {
    try {
      await api.post('/auth/logout');
      user.value = null;
    } catch (error) {
      console.error('Logout failed:', error);
    }
  }

  function loginWithGitHub() {
    const url = process.env.NODE_ENV == 'development' ? 'http://localhost:4000/api' : '/api';
    window.location.href = `${url}/auth/github/login/`;
  }

  return {
    user,
    loading,
    isAuthenticated,
    fetchUser,
    logout,
    loginWithGitHub,
  };
}
