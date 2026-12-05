import { MotionConfig, motion } from "framer-motion";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./auth";
import Footer from "./components/Footer";
import Navbar from "./components/Navbar";
import { LiveNotifications } from "./notifications";
import { hasBeenWelcomed, page } from "./motion";
import AgentOnboarding from "./pages/AgentOnboarding";
import AgentProfile from "./pages/AgentProfile";
import FindAgents from "./pages/FindAgents";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Saved from "./pages/Saved";
import Activity from "./pages/console/Activity";
import Agents from "./pages/console/Agents";
import Insights from "./pages/console/Insights";
import Reports from "./pages/console/Reports";
import ReviewModeration from "./pages/console/ReviewModeration";
import Approvals from "./pages/console/Approvals";
import ConsoleLayout from "./pages/console/ConsoleLayout";
import ConsoleListings from "./pages/console/ConsoleListings";
import Overview from "./pages/console/Overview";
import Users from "./pages/console/Users";
import Inbox from "./pages/Inbox";
import ListingDetail from "./pages/ListingDetail";
import ListingForm from "./pages/ListingForm";
import Listings from "./pages/Listings";
import Login from "./pages/Login";
import MyListings from "./pages/MyListings";
import Register from "./pages/Register";
import SeekerOnboarding from "./pages/SeekerOnboarding";
import Welcome from "./pages/Welcome";

function RequireAuth({ children, realtorOnly = false, staffOnly = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <p>Loading…</p>;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (staffOnly && !user.is_staff) return <Navigate to="/" replace />;
  if (realtorOnly && !user.is_realtor && !user.is_staff) return <Navigate to="/onboarding/agent" replace />;
  return children;
}

/** First-time visitors to the home page see the welcome screen once. */
function Home() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (!loading && !user && !hasBeenWelcomed() && !location.search) return <Navigate to="/welcome" replace />;
  return <Listings />;
}

const agentRoute = (element) => <RequireAuth realtorOnly>{element}</RequireAuth>;

export default function App() {
  const location = useLocation();
  const fullScreen = location.pathname === "/welcome";
  // The console animates its own sections, so keep one key for the whole /console area.
  const pageKey = location.pathname.startsWith("/console")
    ? "/console"
    : location.pathname.startsWith("/inbox")
      ? "/inbox"
      : location.pathname;

  return (
    <MotionConfig reducedMotion="user">
      <LiveNotifications />
      {!fullScreen && <Navbar />}
      {/*
        Enter-only page transition: a new key remounts <main> and plays the fade-in.
        (No AnimatePresence/exit here: waiting for an exit animation can leave the next page
        blank with React Router, which is the bug this replaces.)
      */}
      <motion.main
          key={pageKey}
          className={fullScreen ? "" : "container"}
          variants={page}
          initial="initial"
          animate="animate"
        >
          <Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/welcome" element={<Welcome />} />
            <Route path="/listings/:id" element={<ListingDetail />} />
            <Route path="/agents" element={<FindAgents />} />
            <Route path="/agents/:id" element={<AgentProfile />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route
              path="/saved"
              element={
                <RequireAuth>
                  <Saved />
                </RequireAuth>
              }
            />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/onboarding/seeker" element={<SeekerOnboarding />} />
            <Route path="/onboarding/agent" element={<AgentOnboarding />} />
            <Route
              path="/inbox/:id?"
              element={
                <RequireAuth>
                  <Inbox />
                </RequireAuth>
              }
            />
            <Route path="/dashboard" element={<Navigate to="/inbox" replace />} />
            <Route path="/agent/listings" element={agentRoute(<MyListings />)} />
            <Route path="/agent/listings/new" element={agentRoute(<ListingForm />)} />
            <Route path="/agent/listings/:id/edit" element={agentRoute(<ListingForm key="edit" />)} />
            <Route
              path="/console"
              element={
                <RequireAuth staffOnly>
                  <ConsoleLayout />
                </RequireAuth>
              }
            >
              <Route index element={<Overview />} />
              <Route path="approvals" element={<Approvals />} />
              <Route path="listings" element={<ConsoleListings />} />
              <Route path="users" element={<Users />} />
              <Route path="reports" element={<Reports />} />
              <Route path="agents" element={<Agents />} />
              <Route path="insights" element={<Insights />} />
              <Route path="reviews" element={<ReviewModeration />} />
              <Route path="activity" element={<Activity />} />
            </Route>
            <Route
              path="*"
              element={
                <div className="empty">
                  <h1>Page not found</h1>
                  <p className="muted">That page doesn't exist or has moved.</p>
                  <a className="button" href="/">
                    Go to listings
                  </a>
                </div>
              }
            />
          </Routes>
        </motion.main>
      {!fullScreen && <Footer />}
    </MotionConfig>
  );
}
