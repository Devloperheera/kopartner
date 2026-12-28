/**
 * BookServices — legacy redirect to FindKoPartner.
 * Booking is now done via the payment-first flow on FindKoPartner page.
 */
import { Navigate } from 'react-router-dom';

const BookServices = () => <Navigate to="/find-kopartner" replace />;

export default BookServices;
