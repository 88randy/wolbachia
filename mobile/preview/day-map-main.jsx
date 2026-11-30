import { createRoot } from "react-dom/client";
import { I18nProvider } from "../src/i18n/I18nProvider.tsx";
import { ThemeProvider } from "../src/theme/ThemeProvider.tsx";
import { DayMapPreview } from "./DayMapPreview.jsx";
import "./preview.css";

const parameters = new URLSearchParams(window.location.search);
const scheme = parameters.get("theme") === "dark" ? "dark" : "light";
const locale = parameters.get("lang") === "en" ? "en" : "es-MX";

createRoot(document.getElementById("root")).render(
  <>
    <p className="renderer-label">
      React Native Web · actual map UI components · 34 synthetic task fixtures.
      <br />
      The grid is not a native map. GPS, MapLibre camera, S24, Android and TalkBack remain
      unverified.
    </p>
    <div className="device-frame">
      <I18nProvider locale={locale}>
        <ThemeProvider scheme={scheme}>
          <DayMapPreview />
        </ThemeProvider>
      </I18nProvider>
    </div>
  </>,
);
