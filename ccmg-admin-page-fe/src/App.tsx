import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './App.css';

import AntdThemeProvider from './providers/AntdThemeProvider';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './features/auth/components/LoginPage';
import AdminLayout from './components/layout/AdminLayout';

// Cấu hình cache mặc định cho dữ liệu quản trị để hạn chế gọi API lặp khi chuyển màn hình.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60 * 5,
    },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AntdThemeProvider>
      <BrowserRouter>
        <DndProvider backend={HTML5Backend}>
          <AuthProvider>
            <Routes>
              {/* Trang đăng nhập nằm ngoài ProtectedRoute để người dùng chưa xác thực vẫn truy cập được. */}
              <Route path="/login" element={<LoginPage />} />

              {/* Các route quản trị dùng chung layout và yêu cầu xác thực phiên đăng nhập. */}
              <Route
                path="/*"
                element={(
                  <ProtectedRoute>
                    <AdminLayout />
                  </ProtectedRoute>
                )}
              />
            </Routes>

            <ToastContainer
              position="top-right"
              autoClose={2500}
              hideProgressBar={false}
              newestOnTop
              closeOnClick
              rtl={false}
              pauseOnFocusLoss={false}
              draggable
              pauseOnHover={false}
            />
          </AuthProvider>
        </DndProvider>
      </BrowserRouter>
    </AntdThemeProvider>
  </QueryClientProvider>
);

export default App;
