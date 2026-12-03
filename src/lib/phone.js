// Phone width (600px or less, the same line as the phone cards in app.css), as something a page can react to.
import { reactive } from 'vue';

const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(max-width: 600px)') : null;
export const screenSize = reactive({ phone: !!mq?.matches });
mq?.addEventListener('change', e => { screenSize.phone = e.matches; });
