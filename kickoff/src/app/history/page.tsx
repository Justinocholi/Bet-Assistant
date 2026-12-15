import { HistoryDashboard } from "@/components/history";
import { backtest } from "@/lib/football";

export const metadata = { title: "Prediction History" };

export default function Page() {
  return <HistoryDashboard data={backtest()} />;
}
