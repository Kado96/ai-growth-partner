import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ConfigProvider } from "@/hooks/use-config";
import NewsTicker from "@/components/NewsTicker";
import Index from "./pages/Index.tsx";
import NotFound from "./pages/NotFound.tsx";
import Admin from "./pages/Admin.tsx";
import BlogDetail from "./pages/BlogDetail.tsx";
import BlogList from "./pages/BlogList.tsx";
import KoraAgencyNewDesign from "./pages/KoraAgencyNewDesign.tsx";
import HireMeLayout from "./pages/hireme/HireMeLayout.tsx";
import HireMeOffers from "./pages/hireme/HireMeOffers.tsx";
import HireMeLogin from "./pages/hireme/HireMeLogin.tsx";
import HireMeRegister from "./pages/hireme/HireMeRegister.tsx";
import HireMeDashboard from "./pages/hireme/HireMeDashboard.tsx";
import HireMeOfferDetail from "./pages/hireme/HireMeOfferDetail.tsx";
import { HireMeAuthProvider } from "@/hooks/use-hireme-auth";

import { QuoteProvider, useQuote } from "@/hooks/use-quote";

import QuoteWizard from "@/components/QuoteWizard";
import ChatBot from "@/components/ChatBot";

const GlobalQuoteWizard = () => {
  const { isOpen, serviceId, closeQuote } = useQuote();
  return <QuoteWizard isOpen={isOpen} onClose={closeQuote} initialServiceId={serviceId} />;
};

const PublicChatBot = () => {
  const location = useLocation();
  return location.pathname === '/admin' ? null : <ChatBot />;
};

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ConfigProvider>
      <QuoteProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <HireMeAuthProvider>
              <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/new-design" element={<KoraAgencyNewDesign />} />
                <Route path="/admin" element={<Admin />} />
                <Route path="/blog" element={<BlogList />} />
                <Route path="/blog/:serviceId" element={<BlogDetail />} />
                <Route path="/hireme" element={<HireMeLayout />}>
                  <Route index element={<HireMeOffers />} />
                  <Route path="login" element={<HireMeLogin />} />
                  <Route path="register" element={<HireMeRegister />} />
                  <Route path="dashboard" element={<HireMeDashboard />} />
                  <Route path="offre/:id" element={<HireMeOfferDetail />} />
                </Route>
                <Route path="/opportunites" element={<HireMeLayout />}>
                  <Route index element={<HireMeOffers />} />
                  <Route path="login" element={<HireMeLogin />} />
                  <Route path="register" element={<HireMeRegister />} />
                  <Route path="dashboard" element={<HireMeDashboard />} />
                  <Route path="offre/:id" element={<HireMeOfferDetail />} />
                </Route>
                {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                <Route path="*" element={<NotFound />} />
              </Routes>
              <PublicChatBot />
            </HireMeAuthProvider>
          </BrowserRouter>
          <NewsTicker />
          <GlobalQuoteWizard />
        </TooltipProvider>
      </QuoteProvider>
    </ConfigProvider>
  </QueryClientProvider>
);

export default App;
