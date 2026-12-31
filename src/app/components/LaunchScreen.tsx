import { Navigate } from "react-router";
import { useAppData } from "../contexts/AppDataContext";
import { WelcomeScreen } from "./WelcomeScreen";

export function LaunchScreen() {
  const { ready, user } = useAppData();
  if (!ready) return <div className="grid h-full place-items-center" role="status">Opening your atlas…</div>;
  return user ? <Navigate to="/app/map" replace /> : <WelcomeScreen />;
}
