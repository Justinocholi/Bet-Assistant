import Link from "next/link";
import { CalendarDays } from "lucide-react";

export default function NotFound() {
  return <section className="empty-state">
    <CalendarDays size={26} />
    <h1>Match not found</h1>
    <p>This fixture is outside the current schedule or the link has changed.</p>
    <Link className="button primary" href="/matches">Browse matches</Link>
  </section>;
}
