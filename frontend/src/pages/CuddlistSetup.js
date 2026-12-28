/**
 * CuddlistSetup — legacy redirect to account profile.
 * This page is deprecated. KoPartner setup is now done via Account > Profile.
 */
import { Navigate } from 'react-router-dom';

const CuddlistSetup = () => <Navigate to="/account/profile" replace />;

export default CuddlistSetup;
