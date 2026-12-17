import { sprintf } from 'sprintf-js';
import { LoadedComponents, NavItem } from './config.model';

// Merges extra into base by display name at every level; neither input is mutated.
export function mergeNavItems(base: Array<NavItem>, extra: Array<NavItem>): Array<NavItem> {
  const merged = base.map(item => ({ ...item }));
  extra.forEach(extraItem => {
    const match = extraItem.children?.length
      ? merged.find(item => item.display === extraItem.display && item.children != null)
      : undefined;
    if (match) {
      match.children = mergeNavItems(match.children, extraItem.children);
      match.children.sort((a, b) => a.order - b.order);
    } else {
      merged.push(extraItem);
    }
  });
  return merged;
}

// Returns a copy without items rejected by keep, dropping groups left with no children.
export function pruneNavItems(items: Array<NavItem>, keep: (item: NavItem) => boolean): Array<NavItem> {
  return items.reduce((result, item) => {
    if (!keep(item)) {
      return result;
    }
    if (item.children?.length) {
      const children = pruneNavItems(item.children, keep);
      if (children.length) {
        result.push({ ...item, children });
      }
    } else {
      result.push(item);
    }
    return result;
  }, [] as Array<NavItem>);
}

// Hides items whose module is off in config.json loadedComponents; no flags configured means nothing is hidden.
export function filterByLoadedComponents(items: Array<NavItem>, loaded: LoadedComponents | null | undefined): Array<NavItem> {
  if (!loaded) {
    return items;
  }
  const flags = loaded as Record<string, boolean>;
  return pruneNavItems(items, (item) => !item.component || !!flags[item.component]);
}

// Builds a mailto href for items with kind + mailToPath, e.g. the contact-us link.
export function buildMailToHref(item: NavItem, contactEmail: string): string {
  if (!item?.kind || !item?.mailToPath) {
    return '';
  }
  const email = item.kind === 'contact-us' ? contactEmail : '';
  const subject = item.queryParams?.subject;
  return sprintf(item.mailToPath, email) + '?' + (subject ? 'subject=' + subject : '');
}
