/**
 * FindCuddlist — legacy redirect to FindKoPartner.
 * Kept for backward compatibility with old URLs.
 */
import { Navigate } from 'react-router-dom';

const FindCuddlist = () => <Navigate to="/find-kopartner" replace />;

export default FindCuddlist;
