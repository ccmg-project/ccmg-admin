import React from 'react';
import ReactDOM from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'antd/dist/reset.css';
import './index.css';
import './styles/darkTheme.css';
import App from './App';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Không tìm thấy phần tử root để khởi tạo ứng dụng.');
}

// Khởi tạo React root một lần tại entrypoint để toàn bộ provider nằm trong cùng cây render.
const root = ReactDOM.createRoot(rootElement);
root.render(<App />);
