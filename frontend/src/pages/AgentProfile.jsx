import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { initials, ratingText } from "../components/AgentCard";
import AgentReviews from "../components/AgentReviews";
import { MailIcon, PhoneIcon } from "../components/Icons";
import { Stars } from "../components/Stars";
import ListingCard from "../components/ListingCard";
import { formatDate } from "../format";
import { fadeUp, stagger } from "../motion";
import { useRealtime } from "../realtime";
import useTitle from "../useTitle";

export default function AgentProfile() {
  const { id } = useParams();
  const [agent, setAgent] = useState(null);
  const [listings, setListings] = useState(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useTitle(agent ? `${agent.name}, property agent` : "Agent", agent?.bio);

  const loadAgent = () =>
    api.realtor(id).then(setAgent).catch((err) => setError(err.status === 404 ? "Agent not found." : err.message));
  useEffect(() => {
    loadAgent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => {
    api
      .listings({ realtor: id, page_size: 100 })
      .then((data) => setListings(data.results))
      .catch(() => setListings([]));
  }, [id, tick]);
  useRealtime("listing.changed", () => {
    setTick((t) => t + 1);
    loadAgent(); // counts and areas
  });

  if (error) return <p className="error">{error}</p>;
  if (!agent) return <div className="skeleton skeleton--title" />;

  const facts = [
    ["Agency", agent.agency_name || "Independent agent"],
    ["On the site since", agent.hired_on && formatDate(agent.hired_on)],
    ["For sale", agent.sale_count ?? null],
    ["For rent", agent.rent_count ?? null],
    ["Areas", agent.areas?.length ? agent.areas.join(" · ") : ""],
  ].filter((fact) => fact && fact[1] !== "" && fact[1] != null);
  return (
    <motion.div variants={stagger(0.08)} initial="initial" animate="animate" className="agent-profile">
      <motion.section variants={fadeUp} className="agent-hero">
        {agent.photo ? (
          <img className="agent-hero__avatar" src={agent.photo} alt="" />
        ) : (
          <span className="agent-hero__avatar agent__avatar--initials">{initials(agent.name)}</span>
        )}
        <div className="agent-hero__text">
          <p className="eyebrow">Verified agent{agent.is_featured ? " · Featured" : ""}</p>
          <h1>{agent.name}</h1>
          <a href="#reviews" className="agent-hero__rating">
            <Stars value={agent.average_rating || 0} />
            <span className="small">{ratingText(agent)}</span>
          </a>
          {agent.bio && <p className="muted">{agent.bio}</p>}
          <div className="agent__actions agent__actions--inline">
            <a className="button-outline" href={`tel:${agent.phone}`}>
              <PhoneIcon width={18} height={18} /> {agent.phone}
            </a>
            <a className="button-outline" href={`mailto:${agent.email}`}>
              <MailIcon width={18} height={18} /> Email
            </a>
          </div>
        </div>
        <div className="agent-hero__stat">
          <strong>{agent.listing_count}</strong>
          <span className="muted small">active listing{agent.listing_count === 1 ? "" : "s"}</span>
        </div>
      </motion.section>

      {facts.length > 0 && (
        <motion.dl variants={fadeUp} className="agent-facts">
          {facts.map(([term, value]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </motion.dl>
      )}

      <motion.h2 variants={fadeUp}>Listings by {agent.name.split(" ")[0]}</motion.h2>
      {listings?.length === 0 && <p className="muted">No active listings right now.</p>}
      <motion.div className="grid" variants={stagger(0.06)}>
        {listings?.map((listing) => (
          <motion.div key={listing.id} variants={fadeUp} className="grid__item">
            <ListingCard listing={listing} />
          </motion.div>
        ))}
      </motion.div>
      <div id="reviews">
        <AgentReviews agent={agent} onRatingChanged={loadAgent} />
      </div>
      <p className="agent-profile__links">
        <Link to="/agents">← All agents</Link>
        <Link to="/">Browse all listings</Link>
      </p>
    </motion.div>
  );
}
