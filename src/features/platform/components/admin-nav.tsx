"use client";
import Link from "next/link";
import { useState } from "react";
import {
  Building2, ClipboardList, Coins, History, LayoutDashboard, Lock, Menu, Package, Plus, Receipt, ScrollText, Shield, Store, User, Users, Wallet,
  type LucideIcon,
} from "lucide-react";
import { NAV_GROUPS, type NavIcon, type NavItem, type PlatformSection } from "../nav";
import styles from "./platform.module.css";

const ICONS: Record<NavIcon, LucideIcon> = {
  dashboard: LayoutDashboard, building: Building2, store: Store, plus: Plus, receipt: Receipt, users: Users, wallet: Wallet, coins: Coins,
  trophy: Shield, shield: Shield, history: History, audit: ScrollText, lock: Lock, catalog: Package, user: User,
};

/** Barra lateral permanente agrupada por módulos. En pantallas angostas se pliega detrás del botón «Menú». */
export function AdminNav({ active }: { active: PlatformSection }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`${styles.iconBtn} ${styles.menuBtn}`} aria-expanded={open} aria-controls="admin-nav" onClick={() => setOpen((o) => !o)}>
        <Menu size={18} aria-hidden /> <span>Menú</span>
      </button>
      <nav id="admin-nav" className={styles.nav} data-open={open || undefined} aria-label="Mega Admin">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className={styles.navGroup}>
            <p className={styles.navLabel}>{group.label}</p>
            {(group.items as readonly NavItem[]).map((item) => {
              const Icon = ICONS[item.icon] ?? ClipboardList;
              return (
                <Link key={item.id} href={item.href} aria-current={item.id === active ? "page" : undefined} onClick={() => setOpen(false)}>
                  <Icon size={16} aria-hidden /> {item.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    </>
  );
}
