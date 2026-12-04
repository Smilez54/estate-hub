import { Link } from "react-router-dom";
import Logo from "./Logo";

/** Site footer with quick links and the copyright line. */
export default function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <Logo size={24} />
        <nav className="site-footer__links" aria-label="Footer">
          <Link to="/">Browse homes</Link>
          <Link to="/onboarding/agent">List as an agent</Link>
          <a href="/api/docs/">API docs</a>
        </nav>
        <p className="site-footer__copy">© {year} EstateHub. All rights reserved.</p>
      </div>
    </footer>
  );
}
