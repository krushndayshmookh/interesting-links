import { ref } from 'vue';
import type { SharedLink } from 'src/components/models';

export interface Prefill {
  url: string;
  title: string;
}

const signInOpen = ref(false);
const editorOpen = ref(false);
const editing = ref<SharedLink | null>(null);
const prefill = ref<Prefill | null>(null);
let afterSignIn: (() => void) | null = null;

export function useUi() {
  function openEditor(link: SharedLink | null = null, withPrefill: Prefill | null = null) {
    editing.value = link;
    prefill.value = withPrefill;
    editorOpen.value = true;
  }

  function requestSignIn(then: (() => void) | null = null) {
    afterSignIn = then;
    signInOpen.value = true;
  }

  function signedIn() {
    signInOpen.value = false;
    const next = afterSignIn;
    afterSignIn = null;
    next?.();
  }

  return { signInOpen, editorOpen, editing, prefill, openEditor, requestSignIn, signedIn };
}
