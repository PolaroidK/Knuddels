// Ankündigung, Anheftung, Sperre und Gelesen-Zustand aus nativen Kennzeichnungen lesen.
import { model } from './model.mjs';

export function nativeFlags(row) {
  return model.flags([...row.querySelectorAll('img')].filter(img => !img.closest('[data-pf-ui]')).map(img => ({
    title: img.title, alt: img.alt, src: img.getAttribute('src')
  })), [...row.cells].map(cell => cell.className).join(' '));
}
