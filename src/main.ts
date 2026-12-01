import './style.css';
import { content } from './content';
import type { City } from './city';
import { renderQuickView } from './ui/quick';

// Offline support (production only): see public/sw.js
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => undefined));
}

const canvas = document.getElementById('c') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;
const quick = document.getElementById('quick') as HTMLElement;
document.body.dataset.mode = 'quick';

// The page renders first with no 3D code at all; the city (three.js) is a separate chunk loaded right after.
let cityPromise: Promise<City | null> | null = null;
const loadCity = (): Promise<City | null> => {
  cityPromise ??= import('./city').then((m) => m.startCity(canvas, ui, page.slot));
  return cityPromise;
};

const page = renderQuickView(quick, content, {
  enter: () => void loadCity().then((c) => c?.enter()),
  tour: () => void loadCity().then((c) => c?.startTour()),
});

const warm = () =>
  loadCity().then((city) => {
    if (!city) return page.setCity('none');
    page.setCity('ready');
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => city.setPreviewVisible(e.isIntersecting), { threshold: 0.05 }).observe(page.slot);
  });
if ('requestIdleCallback' in window) (window as unknown as { requestIdleCallback: (f: () => void) => void }).requestIdleCallback(() => void warm());
else setTimeout(() => void warm(), 600);
