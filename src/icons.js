import { createIcons, icons } from 'lucide';

export function refreshIcons(root) {
  createIcons({
    icons,
    nameAttr: 'data-lucide',
    attrs: {
      'stroke-width': 2.1,
      class: 'lc-ic'
    },
    ...(root ? { root } : {})
  });
}
