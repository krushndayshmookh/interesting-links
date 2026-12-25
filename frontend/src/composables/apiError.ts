import axios from 'axios';

/** Turns a failed request into something to show: the server's message when it sent one. */
export function apiError(error: unknown, fallback: string): { status: number; message: string } {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return { status: 0, message: 'Could not reach the server. Check your connection and try again.' };
    }
    const status = error.response.status;
    const data: unknown = error.response.data;
    if (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string') {
      return { status, message: data.error };
    }
    return { status, message: fallback };
  }
  return { status: 0, message: fallback };
}
