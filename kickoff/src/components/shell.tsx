"use client";

import { ChartNoAxesCombined, House, CalendarDays, Star, History, Trophy, Activity } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useFavourites } from "@/lib/store";

const navigation = [
  { href: "/", name: "Home", icon: House },
  { href: "/top-predictions", name: "Top Predictions", icon: Trophy },
  { href: "/matches", name: "Matches", icon: CalendarDays },
  { href: "/favourites", name: "Favourites", icon: Star },
  { href: "/history", name: "History", icon: History },
];

function Navigation({ mobile = false }: { mobile?: boolean }) {
  const path = usePathname();
  return <nav aria-label={mobile ? "Mobile navigation" : "Main navigation"} className={mobile ? "mobile-nav" : "main-nav"}>
    {navigation.map(({ href, name, icon: Icon }) => {
      const current = path === href || (href === "/matches" && path.startsWith("/matches/"));
      return <Link key={href} href={href} className={current ? "active" : ""} aria-current={current ? "page" : undefined}>
        <Icon size={17} strokeWidth={1.9} aria-hidden /> <span>{mobile && href === "/top-predictions" ? "Top Picks" : name}</span>
      </Link>;
    })}
  </nav>;
}

export function Shell({ children }: { children: ReactNode }) {
  useEffect(() => { void useFavourites.persist.rehydrate(); }, []);
  return <>
    <a href="#main-content" className="skip-link">Skip to content</a>
    <header className="site-header">
      <div className="wrap header-inner">
        <Link href="/" className="brand" aria-label="Kickoff home">
          <span className="brand-mark"><ChartNoAxesCombined size={21} strokeWidth={2.8} aria-hidden /></span>
          Kickoff<span className="brand-dot">.</span>
        </Link>
        <Navigation />
        <div className="header-tag"><Activity size={14} aria-hidden /> <span>Football analytics</span></div>
      </div>
    </header>
    <main id="main-content" className="wrap page">{children}</main>
    <footer className="wrap footer">
      <span><strong>Kickoff.</strong> Football probabilities and match analysis.</span>
      <span>Probabilities are estimates. They do not measure betting value.</span>
    </footer>
    <Navigation mobile />
  </>;
}
