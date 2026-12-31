import { Link, NavLink, Outlet, useLocation } from "react-router";
import { Globe2, Luggage, Images, BarChart3, User, WifiOff } from "lucide-react";
import { useAppData } from "../contexts/AppDataContext";
import { useOnlineStatus } from "../lib/use-online";
import { AtlasBrand } from "./AtlasBrand";

const NAV_ITEMS = [
  { path: "/app/map", icon: Globe2, label: "Map" },
  { path: "/app/trips", icon: Luggage, label: "Trips" },
  { path: "/app/memories", icon: Images, label: "Memories" },
  { path: "/app/insights", icon: BarChart3, label: "Insights" },
  { path: "/app/profile", icon: User, label: "Profile" },
];

export function AppLayout() {
  const { pathname } = useLocation();
  const { remote } = useAppData();
  const online = useOnlineStatus();
  const fullScreen = pathname === "/app/slideshow" || pathname.startsWith("/app/memories/");
  const editingTrip = pathname === "/app/add-trip" || pathname.startsWith("/app/trip/");
  const width = fullScreen || pathname === "/app/map" ? "" : editingTrip ? "max-w-[1040px]" : "max-w-3xl";

  return (
    <div className="flex h-full flex-col bg-background">
      {remote && !online && (
        <div role="status" className="flex shrink-0 items-center gap-2 bg-gold-light px-4 py-2 text-sm">
          <WifiOff size={16} className="shrink-0" />
          You’re offline. Text drafts stay on this device until you reconnect and save.
        </div>
      )}
      {!fullScreen && !editingTrip && (
        <nav aria-label="Main" className="order-last shrink-0 border-t pb-[env(safe-area-inset-bottom)] min-[900px]:order-none min-[900px]:border-t-0 min-[900px]:border-b min-[900px]:pb-0">
          <div className="mx-auto flex h-15 max-w-[1560px] items-center justify-between min-[900px]:h-17 min-[900px]:px-[4vw]">
            <Link to="/app/map" className="hidden min-[900px]:flex"><AtlasBrand /></Link>
            {NAV_ITEMS.map(({ path, icon: Icon, label }) => (
              <NavLink key={path} to={path} className="flex h-full flex-1 flex-col items-center justify-center gap-1 border-b-3 border-transparent pt-1 text-[11px] font-medium text-muted-foreground hover:text-foreground aria-[current=page]:border-gold aria-[current=page]:text-foreground min-[900px]:flex-none min-[900px]:flex-row min-[900px]:gap-2 min-[900px]:text-sm">
                <Icon size={20} strokeWidth={1.8} aria-hidden />
                {label}
              </NavLink>
            ))}
            <div id="atlas-tools" className="hidden items-center min-[900px]:flex" />
          </div>
        </nav>
      )}
      <div className={`relative mx-auto min-h-0 w-full flex-1 overflow-hidden ${width}`}>
        <Outlet />
      </div>
    </div>
  );
}
