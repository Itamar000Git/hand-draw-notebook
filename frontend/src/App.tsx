import { useTranslation } from "react-i18next";
import "./App.css";
import CameraView from "./components/CameraView";

function App() {
  const { t, i18n } = useTranslation();
  const nextLanguage = i18n.resolvedLanguage === "he" ? "en" : "he";

  return (
    <main className="app">
      <header className="app-header">
        <h1>{t("app.title")}</h1>
        <button
          type="button"
          lang={nextLanguage}
          onClick={() => i18n.changeLanguage(nextLanguage)}
        >
          {t("language.switch")}
        </button>
      </header>
      <p>{t("app.tagline")}</p>
      <CameraView />
    </main>
  );
}

export default App;