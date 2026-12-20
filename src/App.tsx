import 'react-toastify/dist/ReactToastify.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { ToastContainer } from 'react-toastify';
import { AppProvider } from './app/AppProvider';
import { Router } from './app/Router';

const queryClient = new QueryClient();

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastContainer
        autoClose={5000}
        theme="colored"
        position="top-right"
        limit={3}
        newestOnTop
        pauseOnFocusLoss
      />
      <AppProvider>
        <Router />
      </AppProvider>

      {process.env.NODE_ENV === 'development' && <ReactQueryDevtools />}
    </QueryClientProvider>
  );
}
