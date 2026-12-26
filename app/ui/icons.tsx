// The drawings next to the words in the menu. They repeat the words, so a screen reader skips them.
import type { ComponentChildren } from "preact";

const Icon = ({ children }: { children: ComponentChildren }) => (
  <svg class="icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">{children}</svg>
);

export const ICONS = {
  character: <Icon><circle cx="10" cy="6.5" r="3.2" /><path d="M3.8 16.8c.6-3.4 3-5.3 6.2-5.3s5.600 1.900 6.200 5.300" /></Icon>,
  levelup: <Icon><path d="M10 16.500V4M5 8.700l5-5 5 5" /><path d="M4.500 16.500h11" /></Icon>,
  edit: <Icon><path d="M4 16l.8-3.300L13 4.500l2.500 2.500-8.200 8.200z" /><path d="M11.300 6.200l2.500 2.500" /></Icon>,
  check: <Icon><circle cx="8.700" cy="8.700" r="5" /><path d="M12.500 12.500l4 4" /><path d="M6.600 8.800l1.500 1.500 2.800-3" /></Icon>,
  shelf: <Icon><path d="M3.500 7.500h13v8.500h-13z" /><path d="M2.800 4h14.400v3.500H2.800zM8 11h4" /></Icon>,
  resources: <Icon><ellipse cx="10" cy="5.500" rx="5.700" ry="2.300" /><path d="M4.300 5.500v4.500c0 1.300 2.500 2.300 5.700 2.300s5.700-1 5.700-2.300V5.500" /><path d="M4.300 10v4.500c0 1.300 2.500 2.300 5.700 2.300s5.700-1 5.700-2.300V10" /></Icon>,
  buy: <Icon><path d="M2.800 3.800h2l1.900 8.700h8.400l1.700-6.300H5.500" /><circle cx="8" cy="15.800" r="1.200" /><circle cx="14" cy="15.800" r="1.200" /></Icon>,
  claude: <Icon><path d="M3.500 4h13v9h-7l-3.500 3v-3H3.500z" /><path d="M7 8.500h.010M10 8.500h.010M13 8.500h.010" /></Icon>,
};

export const Mark = () => (
  <svg class="mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path class="gem" d="M12 2l8 6.500L12 22 4 8.500z" /><path class="edge" d="M4 8.500h16M12 2L8.500 8.500 12 22l3.500-13.500z" />
  </svg>
);

export const Arrow = () => <Icon><path d="M7.500 4.500l5.500 5.500-5.500 5.500" /></Icon>;
