import { mount } from "svelte";
import { registerSW } from "virtual:pwa-register";
import "./app.css";
import App from "./App.svelte";

// Service Worker: App startet auch ohne Netz; Updates werden automatisch übernommen.
registerSW({ immediate: true });

// Daten auf dem Gerät möglichst nicht vom Browser aufräumen lassen
navigator.storage?.persist?.().catch(() => {});

export default mount(App, { target: document.getElementById("app")! });
