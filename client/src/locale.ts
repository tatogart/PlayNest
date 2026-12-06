import { create } from "zustand";
import en from "./translations.en.json";
import ru from "./translations.ru.json";
export const useLocale = create<{
  language: "ru" | "en";
  setLanguage: (language: "ru" | "en") => void;
}>((set) => ({
  language: localStorage.getItem("playnest-language") === "en" ? "en" : "ru",
  setLanguage: (language) => {
    localStorage.setItem("playnest-language", language);
    set({ language });
    document.documentElement.lang = language;
  },
}));
export function t(text: string) {
  return useLocale.getState().language === "en"
    ? ((en as Record<string, string>)[text] ?? text)
    : ((ru as Record<string, string>)[text] ?? text);
}
export function L(ru: string, en: string) {
  return useLocale.getState().language === "en" ? en : ru;
}
