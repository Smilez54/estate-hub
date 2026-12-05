import { Link } from "react-router-dom";
import { MailIcon, PhoneIcon } from "./Icons";
import { Stars } from "./Stars";

export function initials(name = "") {
  return name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function ratingText(agent) {
  if (!agent.review_count) return "No reviews yet";
  return `${agent.average_rating} · ${agent.review_count} review${agent.review_count === 1 ? "" : "s"}`;
}

/** What the agent lists: "3 for sale · 1 for rent". */
export function specialityText(agent) {
  const parts = [];
  if (agent.sale_count) parts.push(`${agent.sale_count} for sale`);
  if (agent.rent_count) parts.push(`${agent.rent_count} for rent`);
  return parts.join(" · ") || "No active listings";
}

/** One agent in the "Find an agent" directory. */
export default function AgentCard({ agent }) {
  const profile = `/agents/${agent.id}`;
  return (
    <article className="agent-tile">
      <div className="agent-tile__head">
        <Link to={profile} className="agent-tile__avatar-link" tabIndex={-1} aria-hidden="true">
          {agent.photo ? (
            <img className="agent-tile__avatar" src={agent.photo} alt="" loading="lazy" />
          ) : (
            <span className="agent-tile__avatar agent__avatar--initials">{initials(agent.name)}</span>
          )}
        </Link>
        <div className="agent-tile__who">
          <h3>
            <Link to={profile}>{agent.name}</Link>
          </h3>
          <p className="muted small">{agent.agency_name || "Independent agent"}</p>
          <span className="agent__rating">
            <Stars value={agent.average_rating || 0} size={14} />
            <span className="small">{ratingText(agent)}</span>
          </span>
        </div>
        {agent.is_featured && <span className="pill agent-tile__featured">Featured</span>}
      </div>

      <dl className="agent-tile__facts">
        <div>
          <dt>Active listings</dt>
          <dd>{agent.listing_count}</dd>
        </div>
        <div>
          <dt>Lists</dt>
          <dd>{specialityText(agent)}</dd>
        </div>
        {agent.areas?.length > 0 && (
          <div className="agent-tile__wide">
            <dt>Areas</dt>
            <dd>{agent.areas.join(" · ")}</dd>
          </div>
        )}
      </dl>

      <div className="agent-tile__actions">
        <a className="button-outline" href={`tel:${agent.phone}`} aria-label={`Call ${agent.name}`}>
          <PhoneIcon width={16} height={16} /> Call
        </a>
        <a className="button-outline" href={`mailto:${agent.email}`} aria-label={`Email ${agent.name}`}>
          <MailIcon width={16} height={16} /> Email
        </a>
        <Link className="button" to={profile}>
          View profile
        </Link>
      </div>
    </article>
  );
}
