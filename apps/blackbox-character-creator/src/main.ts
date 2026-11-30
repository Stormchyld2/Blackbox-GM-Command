import "@blackbox/shared-ui/tokens.css";
import "@blackbox/shared-ui/base.css";
import "./theme.css";
import App from "./App.svelte";
import { mount } from "svelte";

mount(App, { target: document.getElementById("app")! });
