import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './globals.css';
import { initI18n } from '@/i18n';

// The app is imported only once the dictionary is in: texts are translated the
// moment a module is evaluated (labels in module constants included), so no
// app module may load before its language does.
void initI18n().then(() => import('./bootstrap'));
