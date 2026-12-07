import { t } from "./locale";
import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./retro.css";
import "./social.css";
class Boundary extends React.Component<
  { children: React.ReactNode },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <div className="fatal">
        <h1>{t("Ой, пиксель споткнулся.")}</h1>
        <p>{t("Перезагрузите рабочий стол. Ваш аккаунт сохранён.")}</p>
        <button onClick={() => location.reload()}>{t("Перезагрузить")}</button>
      </div>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <Boundary>
    <App />
  </Boundary>,
);
