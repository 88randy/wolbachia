import "@fontsource/source-sans-3/latin-400.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-500.css";
import "@fontsource/source-sans-3/latin-500.css";
import "@fontsource/source-sans-3/latin-600.css";
import "@fontsource/source-sans-3/latin-700.css";
import "@wolbachia/tokens/tokens.css";
import "./styles/global.css";
import "./styles/tailwind.css";
import { startApp } from "./app/start-app";

const container = document.getElementById("root");
if (container === null) {
  throw new Error("Missing #root element in index.html");
}

startApp(container, import.meta.env).catch((error: unknown) => {
  console.error("The app failed to start", error);
});
