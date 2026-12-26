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
// Where central sign-in, which leaves the page, comes back to.
const returnTo = ref('/');

export function useUi() {
  function openEditor(link: SharedLink | null = null, withPrefill: Prefill | null = null) {
    editing.value = link;
    prefill.value = withPrefill;
    editorOpen.value = true;
  }

  function requestSignIn(then: (() => void) | null = null, comeBackTo = '/') {
    afterSignIn = then;
    returnTo.value = comeBackTo;
    signInOpen.value = true;
  }

  function signedIn() {
    signInOpen.value = false;
    const next = afterSignIn;
    afterSignIn = null;
    next?.();
  }

  return { signInOpen, returnTo, editorOpen, editing, prefill, openEditor, requestSignIn, signedIn };
}
