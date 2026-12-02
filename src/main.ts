import "@/assets/css/tailwind.css";
import "@/assets/css/github.css";

import { createApp } from "vue";
import { createPinia } from "pinia";

import { FontAwesomeIcon } from "@fortawesome/vue-fontawesome";
import "@/icons";

import App from "./App.vue";
import router from "./router";

const app = createApp(App);

app.use(createPinia());
app.use(router);

app.component("FontAwesomeIcon", FontAwesomeIcon);

router.isReady().then(() => {
  app.mount("#app");
});
