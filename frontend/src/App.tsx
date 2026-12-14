import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { NavigationDashboard } from "@/pages/NavigationDashboard";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<NavigationDashboard />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
