// The phone's page is on screen whenever the app runs (its frames stop by themselves while the app
// is away), so the kit's window (./bare) is never hidden. The desktop app tells this from its
// window's events; the phone has none of them and keeps it on.

import { ref } from "vue";

export const visible = ref(true);
