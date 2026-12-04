import { Navigate, Route, Routes } from 'react-router-dom'
import DeviceFrame from './components/DeviceFrame.jsx'
import { ToastProvider } from './components/Toast.jsx'
import Layout from './components/Layout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import Login from './pages/Login.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Expenses from './pages/Expenses.jsx'
import Receipts from './pages/Receipts.jsx'
import Shopping from './pages/Shopping.jsx'
import Votes from './pages/Votes.jsx'
import Fund from './pages/Fund.jsx'
import Add from './pages/Add.jsx'
import More from './pages/More.jsx'
import Messages from './pages/Messages.jsx'
import Thread from './pages/Thread.jsx'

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
        <Route path="/reminders" element={<Navigate to="/expenses?seg=bills" replace />} />
        <Route path="/add" element={<Add />} />
        <Route path="/more" element={<More />} />
        <Route path="/messages" element={<Messages />} />
        <Route path="/messages/:otherId" element={<Thread />} />
        <Route path="/votes" element={<Votes />} />
        <Route path="/fund" element={<Fund />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </ToastProvider>
    </DeviceFrame>
  )
}
