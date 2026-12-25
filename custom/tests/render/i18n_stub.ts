// i18n for render tests: English texts, without Vite's import.meta.glob
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import En from '../../../assets/i18n/en.json';

i18n.use(initReactI18next).init({ resources: { en: { translation: En } }, lng: 'en', fallbackLng: 'en', interpolation: { escapeValue: false } });
export default i18n;
