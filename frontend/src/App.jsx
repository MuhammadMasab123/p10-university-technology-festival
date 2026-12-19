import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import Home from './pages/Home';
import Events from './pages/Events';
import EventDetails from './pages/EventDetails';
import Login from './pages/Login';
import Register from './pages/Register';
import ParticipantDashboard from './pages/ParticipantDashboard';
import MyProfile from './pages/MyProfile';
import OrganizerDashboard from './pages/OrganizerDashboard';
import ManageEvents from './pages/ManageEvents';
import EventForm from './pages/EventForm';
import AdminDashboard from './pages/AdminDashboard';
import Users from './pages/Users';
import JudgeDashboard from './pages/JudgeDashboard';
import MyEntries from './pages/MyEntries';
import MyTeams from './pages/MyTeams';
import Invitations from './pages/Invitations';
import Notices from './pages/Notices';
import OrganizerEntries from './pages/OrganizerEntries';
import Program from './pages/Program';
import Results from './pages/Results';
import MySessions from './pages/MySessions';
import Statements from './pages/Statements';
import AdminOperations from './pages/AdminOperations';
import OrganizerProgram from './pages/OrganizerProgram';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="events" element={<Events />} />
        <Route path="events/:code" element={<EventDetails />} />
        <Route path="program" element={<Program />} />
        <Route path="results" element={<Results />} />
        <Route path="sign-in" element={<Login />} />
        <Route path="login" element={<Navigate to="/sign-in" replace />} />
        <Route path="register" element={<Register />} />
        <Route element={<ProtectedRoute roles={['Participant']} />}>
          <Route path="participant" element={<ParticipantDashboard />} />
          <Route path="my-entries" element={<MyEntries />} />
          <Route path="my-sessions" element={<MySessions />} />
          <Route path="statements" element={<Statements />} />
          <Route path="my-teams" element={<MyTeams />} />
          <Route path="invitations" element={<Invitations />} />
          <Route path="notices" element={<Notices />} />
          <Route path="profile" element={<MyProfile />} />
        </Route>
        <Route element={<ProtectedRoute roles={['Organizer']} />}>
          <Route path="organizer" element={<OrganizerDashboard />} />
          <Route path="organizer/events" element={<ManageEvents />} />
          <Route path="organizer/events/new" element={<EventForm />} />
          <Route path="organizer/events/:code/edit" element={<EventForm />} />
          <Route path="organizer/events/:code/entries" element={<OrganizerEntries />} />
          <Route path="organizer/events/:code/program" element={<OrganizerProgram />} />
          <Route path="notices" element={<Notices />} />
        </Route>
        <Route element={<ProtectedRoute roles={['Administrator']} />}>
          <Route path="admin" element={<AdminDashboard />} />
          <Route path="admin/users" element={<Users />} />
          <Route path="admin/operations" element={<AdminOperations />} />
        </Route>
        <Route element={<ProtectedRoute roles={['Judge']} />}>
          <Route path="judge" element={<JudgeDashboard />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
