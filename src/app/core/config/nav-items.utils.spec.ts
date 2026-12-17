import { NavItem } from './config.model';
import { buildMailToHref, filterByLoadedComponents, mergeNavItems, pruneNavItems } from './nav-items.utils';

describe('nav-items utils', () => {

  describe('mergeNavItems', () => {
    it('merges children into a nested group with the same display name', () => {
      const base: Array<NavItem> = [
        { display: 'Register', children: [
          { display: 'Substance', order: 10, children: [{ display: 'Chemical', path: 'c', order: 10 }] }
        ] }
      ];
      const extra: Array<NavItem> = [
        { display: 'Register', children: [
          { display: 'Substance', children: [{ display: 'G2', path: 'g2', order: 90 }] },
          { display: 'Product', path: 'p', order: 20 }
        ] }
      ];

      const merged = mergeNavItems(base, extra);

      expect(merged.length).toBe(1);
      expect(merged[0].children.map(i => i.display)).toEqual(['Substance', 'Product']);
      expect(merged[0].children[0].children.map(i => i.display)).toEqual(['Chemical', 'G2']);
    });

    it('keeps the old flat merge: concatenates children and sorts them by order', () => {
      const base: Array<NavItem> = [{ display: 'Register', children: [{ display: 'Chemical', path: 'c', order: 10 }] }];
      const extra: Array<NavItem> = [
        { display: 'Register', children: [{ display: 'Product', path: 'p', order: 5 }] },
        { display: 'Browse', path: 'b' }
      ];

      const merged = mergeNavItems(base, extra);

      expect(merged.map(i => i.display)).toEqual(['Register', 'Browse']);
      expect(merged[0].children.map(i => i.display)).toEqual(['Product', 'Chemical']);
    });

    it('does not mutate the base list', () => {
      const base: Array<NavItem> = [{ display: 'Register', children: [{ display: 'Chemical', path: 'c', order: 10 }] }];

      mergeNavItems(base, [{ display: 'Register', children: [{ display: 'Product', path: 'p', order: 20 }] }]);

      expect(base[0].children.length).toBe(1);
    });
  });

  describe('pruneNavItems', () => {
    const loaded: Record<string, boolean> = { impurities: true };
    const keep = (item: NavItem) => !item.component || !!loaded[item.component];

    it('removes rejected items at every level', () => {
      const items: Array<NavItem> = [
        { display: 'Register', children: [
          { display: 'Impurities', component: 'impurities', path: 'i' },
          { display: 'In Vitro', children: [
            { display: 'Assay', component: 'invitropharmacology', path: 'a' },
            { display: 'Other', path: 'o' }
          ] }
        ] }
      ];

      const pruned = pruneNavItems(items, keep);

      expect(pruned[0].children.map(i => i.display)).toEqual(['Impurities', 'In Vitro']);
      expect(pruned[0].children[1].children.map(i => i.display)).toEqual(['Other']);
    });

    it('drops a group whose children were all removed', () => {
      const items: Array<NavItem> = [
        { display: 'In Vitro', children: [{ display: 'Assay', component: 'invitropharmacology', path: 'a' }] },
        { display: 'Home', path: 'home' }
      ];

      expect(pruneNavItems(items, keep).map(i => i.display)).toEqual(['Home']);
    });

    it('does not mutate the input list', () => {
      const items: Array<NavItem> = [{ display: 'Register', children: [{ display: 'Assay', component: 'x', path: 'a' }, { display: 'B', path: 'b' }] }];

      pruneNavItems(items, keep);

      expect(items[0].children.length).toBe(2);
    });
  });

  describe('filterByLoadedComponents', () => {
    const items: Array<NavItem> = [
      { display: 'Register', children: [
        { display: 'Substance', children: [{ display: 'Chemical', path: 'c' }, { display: 'G2', component: 'ssg2', path: 'g2' }] },
        { display: 'Impurities', component: 'impurities', children: [{ display: 'Compare', component: 'impurities', path: 'ic' }] },
        { display: 'Search', component: '', path: 's' }
      ] }
    ];

    it('hides every module item when all modules are off', () => {
      const result = filterByLoadedComponents(items, { impurities: false, ssg2: false, applications: false });

      expect(result[0].children.map(i => i.display)).toEqual(['Substance', 'Search']);
      expect(result[0].children[0].children.map(i => i.display)).toEqual(['Chemical']);
    });

    it('treats a module missing from the flags as off', () => {
      const result = filterByLoadedComponents(items, { impurities: true });

      expect(result[0].children.map(i => i.display)).toEqual(['Substance', 'Impurities', 'Search']);
      expect(result[0].children[0].children.map(i => i.display)).toEqual(['Chemical']);
    });

    it('hides nothing when config has no loadedComponents', () => {
      expect(filterByLoadedComponents(items, null)).toBe(items);
      expect(filterByLoadedComponents(items, undefined)).toBe(items);
    });
  });

  describe('buildMailToHref', () => {
    it('fills the contact email and subject for contact-us items', () => {
      const item: NavItem = { display: 'Email', kind: 'contact-us', mailToPath: 'mailto:%s', queryParams: { subject: 'Help' } };

      expect(buildMailToHref(item, 'a@b.org')).toBe('mailto:a@b.org?subject=Help');
    });

    it('returns an empty string for items without kind or mailToPath', () => {
      expect(buildMailToHref({ display: 'X', path: 'x' }, 'a@b.org')).toBe('');
    });
  });
});
