import { useId } from 'react';

/**
 * Gradient ids for one stage instance. Two copies of a stage on one page (select
 * cards, the arena) must not share ids, or one would paint with the other's gradients.
 */
export function useSvgIds() {
  const prefix = `st${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const id = (name: string) => `${prefix}-${name}`;
  return { id, url: (name: string) => `url(#${id(name)})` };
}
