// File chính của ứng dụng React - cấu hình routing và providers
import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './App.css';

import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './features/auth/components/LoginPage';
import AdminLayout from './components/layout/AdminLayout';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';

// Cấu hình React Query - cache data 5 phút
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60 * 5,
    },
  },
});

const App = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <DndProvider backend={HTML5Backend}>
          <AuthProvider>
            <Routes>
              {/* Trang đăng nhập - ai cũng vào được */}
              <Route path="/login" element={<LoginPage />} />

              {/* Các trang admin - phải đăng nhập mới vào được */}
              <Route
                path="/*"
                element={
                  <ProtectedRoute>
                    <AdminLayout />
                  </ProtectedRoute>
                }
              />
            </Routes>

            <ToastContainer
              position="top-right"
              autoClose={2500}
              hideProgressBar={false}
              newestOnTop={true}
              closeOnClick
              rtl={false}
              pauseOnFocusLoss={false}
              draggable
              pauseOnHover={false}
            />
          </AuthProvider>
        </DndProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
};

export default App;