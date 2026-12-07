
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { AuthProvider } from "./context/AuthContext";
import {
  GuestRoute,
  PrivateRoute,
  AdminRoute,
  StaffRoute,
} from "./components/ProtectedRoute";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import BottomNav from "./components/BottomNav";
import AdminLayout from "./components/AdminLayout";
import POSLayout from "./components/POSLayout";

import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import CourtsPage from "./pages/CourtsPage";
import ScheduleMatrixPage from "./pages/ScheduleMatrixPage";
import BookingPage from "./pages/BookingPage";
import MyBookingsPage from "./pages/MyBookingsPage";
import EventsPage from "./pages/EventsPage";
import EventDetailPage from "./pages/EventDetailPage";
import MyRegistrationsPage from "./pages/MyRegistrationsPage";
import ReviewPage from "./pages/ReviewPage";
import ProfilePage from "./pages/ProfilePage";

import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminCourts from "./pages/admin/AdminCourts";
import AdminBookings from "./pages/admin/AdminBookings";
import AdminUsers from "./pages/admin/AdminUsers";
import AdminPricing from "./pages/admin/AdminPricing";
import AdminMaintenance from "./pages/admin/AdminMaintenance";
import MaintenanceTicketDetail from "./pages/admin/MaintenanceTicketDetail";
import AdminInspections from "./pages/admin/AdminInspections";
import AdminEvents from "./pages/admin/AdminEvents";
import MaintenanceCalendar from "./pages/admin/MaintenanceCalendar";
import AdminPOS from "./pages/admin/AdminPOS";
import AdminProducts from "./pages/admin/AdminProducts";
import AdminRentals from "./pages/admin/AdminRentals";
import AdminAnalytics from "./pages/admin/AdminAnalytics";
import AdminCancellationPolicy from "./pages/admin/AdminCancellationPolicy";
import AdminSettings from "./pages/admin/AdminSettings";
import POSDashboard from "./pages/pos/POSDashboard";
import POSCheckIn from "./pages/pos/POSCheckIn";
import POSWalkIn from "./pages/pos/POSWalkIn";
import POSCourtCheck from "./pages/pos/POSCourtCheck";
import POSMaintenance from "./pages/pos/POSMaintenance";
import POSOrders from "./pages/pos/POSOrders";
import POSShift from "./pages/pos/POSShift";
import RacketServiceDesk from "./components/RacketServiceDesk";
import PaymentResult from "./pages/PaymentResult";
import RacketServicePage from "./pages/RacketServicePage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public & User routes - with Navbar + Footer + BottomNav */}
          <Route
            path="/*"
            element={
              <div className="min-h-screen flex flex-col">
                <Navbar />
                <main className="flex-1">
                  <Routes>
                    <Route path="/" element={<HomePage />} />
                    <Route
                      path="/login"
                      element={
                        <GuestRoute>
                          <LoginPage />
                        </GuestRoute>
                      }
                    />
                    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                    <Route
                      path="/register"
                      element={
                        <GuestRoute>
                          <RegisterPage />
                        </GuestRoute>
                      }
                    />
                    <Route path="/courts" element={<CourtsPage />} />
                    <Route path="/schedule" element={<ScheduleMatrixPage />} />

                    <Route
                      path="/profile"
                      element={
                        <PrivateRoute>
                          <ProfilePage />
                        </PrivateRoute>
                      }
                    />

                    <Route
                      path="/book/:courtId"
                      element={
                        <PrivateRoute>
                          <BookingPage />
                        </PrivateRoute>
                      }
                    />
                    <Route
                      path="/my-bookings"
                      element={
                        <PrivateRoute>
                          <MyBookingsPage />
                        </PrivateRoute>
                      }
                    />
                    <Route
                      path="/my-registrations"
                      element={
                        <PrivateRoute>
                          <MyRegistrationsPage />
                        </PrivateRoute>
                      }
                    />
                    <Route path="/events" element={<EventsPage />} />
                    <Route path="/events/:id" element={<EventDetailPage />} />
                    <Route
                      path="/reviews"
                      element={
                        <PrivateRoute>
                          <ReviewPage />
                        </PrivateRoute>
                      }
                    />
                    <Route
                      path="/racket-service"
                      element={<RacketServicePage />}
                    />
                    <Route path="/payment/result" element={<PaymentResult />} />
                    <Route path="/payment/return" element={<PaymentResult />} />
                  </Routes>
                </main>
                <Footer />
                <BottomNav />
              </div>
            }
          />

          {/* Admin routes - with AdminLayout (sidebar) */}
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminLayout />
              </AdminRoute>
            }
          >
            <Route index element={<AdminDashboard />} />
            <Route path="courts" element={<AdminCourts />} />
            <Route path="bookings" element={<AdminBookings />} />
            <Route path="pricing" element={<AdminPricing />} />
            <Route path="maintenance" element={<AdminMaintenance />} />
            <Route path="racket-service" element={<RacketServiceDesk />} />
            <Route
              path="maintenance/calendar"
              element={<MaintenanceCalendar />}
            />
            <Route
              path="maintenance/:id"
              element={<MaintenanceTicketDetail />}
            />
            <Route path="inspections" element={<AdminInspections />} />
            <Route path="events" element={<AdminEvents />} />
            <Route path="pos" element={<AdminPOS />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="rentals" element={<AdminRentals />} />
            <Route path="analytics" element={<AdminAnalytics />} />
            <Route path="users" element={<AdminUsers />} />
            <Route
              path="cancellation-policy"
              element={<AdminCancellationPolicy />}
            />
            <Route path="settings" element={<AdminSettings />} />
          </Route>

          {/* POS Staff routes - dedicated compact layout */}
          <Route
            path="/pos"
            element={
              <StaffRoute>
                <POSLayout />
              </StaffRoute>
            }
          >
            <Route index element={<POSDashboard />} />
            <Route path="checkin" element={<POSCheckIn />} />
            <Route path="checklist" element={<POSCourtCheck />} />
            <Route path="maintenance" element={<POSMaintenance />} />
            <Route path="walkin" element={<POSWalkIn />} />
            <Route path="orders" element={<POSOrders />} />
            <Route path="racket-service" element={<RacketServiceDesk />} />
            <Route path="shift" element={<POSShift />} />
          </Route>
        </Routes>

        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              fontFamily: "Be Vietnam Pro, sans-serif",
              fontWeight: 700,
              borderRadius: 12,
              boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
            },
            success: {
              iconTheme: { primary: "#0D9D57", secondary: "white" },
            },
          }}
        />
      </BrowserRouter>
    </AuthProvider>
  );
}
