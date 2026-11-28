import { Link } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { ArrowRightIcon } from '../components/Icons';

export default function NotFoundPage() {
  return (
    <div className="notfound">
      <Logo size={40} />
      <h1>Page not found</h1>
      <p>The page you are looking for does not exist or has moved.</p>
      <div className="notfound__actions">
        <Link to="/" className="btn btn--primary">
          Back to home
          <ArrowRightIcon size={16} />
        </Link>
        <Link to="/chat" className="btn btn--outline">
          Open Abumusa AI
        </Link>
      </div>
    </div>
  );
}
