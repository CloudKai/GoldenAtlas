import { RouterProvider } from "react-router/dom";
import { router } from "./routes";
import { ThemeProvider } from "./contexts/ThemeContext";
import { AppDataProvider } from "./contexts/AppDataContext";
import { PreferencesSync } from "./components/PreferencesSync";

export default function App() {
  return (
    <ThemeProvider>
      <AppDataProvider>
        <PreferencesSync />
        <div className="app-canvas">
          <div className="app-frame relative h-dvh overflow-hidden bg-background">
            <RouterProvider router={router} />
          </div>
        </div>
      </AppDataProvider>
    </ThemeProvider>
  );
}
