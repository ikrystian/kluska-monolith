import '@fontsource-variable/figtree/wght.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import './globals.css';
import { initI18n } from '@/i18n';

// The app is imported only once the dictionary is in: texts are translated the
// moment a module is evaluated (labels in module constants included), so no
// app module may load before its language does.
void initI18n().then(() => import('./bootstrap'));
