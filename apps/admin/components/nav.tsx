'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export interface NavItem {
  href: string;
  label: string;
  badge?: number;
  section?: string;
}

export function Nav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  let lastSection: string | undefined;

  return (
    <nav>
      {items.map((item) => {
        const heading = item.section && item.section !== lastSection ? item.section : null;
        lastSection = item.section ?? lastSection;
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <div key={item.href}>
            {heading && <div className="nav-section">{heading}</div>}
            <Link href={item.href} className="nav-link" aria-current={active ? 'page' : undefined}>
              <span>{item.label}</span>
              {item.badge ? <span className="badge warn">{item.badge}</span> : null}
            </Link>
          </div>
        );
      })}
    </nav>
  );
}
