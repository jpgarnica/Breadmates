import { Navigate, Route, Routes } from 'react-router-dom'
import DeviceFrame from './components/DeviceFrame.jsx'
import { ToastProvider } from './components/Toast.jsx'
import Layout from './components/Layout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import Login from './pages/Login.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Expenses from './pages/Expenses.jsx'
import Receipts from './pages/Receipts.jsx'
import Reminders from './pages/Reminders.jsx'
import Shopping from './pages/Shopping.jsx'
import Votes from './pages/Votes.jsx'
import Fund from './pages/Fund.jsx'

export default function App() {
  return (
    <DeviceFrame>
    <ToastProvider>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<Dashboard />} />
        <Route path="/expenses" element={<Expenses />} />
        <Route path="/receipts" element={<Receipts />} />
        <Route path="/shopping" element={<Shopping />} />
        <Route path="/reminders" element={<Reminders />} />
        <Route path="/votes" element={<Votes />} />
        <Route path="/fund" element={<Fund />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </ToastProvider>
    </DeviceFrame>
  )
}
