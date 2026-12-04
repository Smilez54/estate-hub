import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { formatPriceShort } from "../../format";
import { fadeUp, stagger } from "../../motion";
import { useRealtime } from "../../realtime";

function Funnel({ stages }) {
  const top = Math.max(1, stages[0]?.count || 1);
  return (
    <ol className="funnel">
      {stages.map((s, i) => {
        const prev = i > 0 ? stages[i - 1].count : null;
        const rate = prev ? Math.round((s.count / prev) * 100) : null;
        return (
          <li key={s.stage}>
            <span className="funnel__label">{s.stage}</span>
            <span className="funnel__track">
              <motion.span className="funnel__bar" initial={{ width: 0 }} animate={{ width: `${Math.max(2, (s.count / top) * 100)}%` }} transition={{ duration: 0.7, delay: i * 0.08 }} />
            </span>
            <strong>{s.count.toLocaleString()}</strong>
            <span className="muted small funnel__rate">{rate != null ? `${rate}% of previous` : ""}</span>
          </li>
        );
      })}
    </ol>
  );
}

export default function Insights() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    api.admin.insights().then(setData).catch((err) => setError(err.message));
  }, [tick]);
  useRealtime(["listing.changed", "inquiry.created", "inquiry.updated", "message.created"], () => setTick((t) => t + 1));

  if (error) return <p className="error">{error}</p>;
  if (!data) return <div className="skeleton skeleton--gallery" />;

  return (
    <>
      <header className="console__head">
        <h1>Insights</h1>
        <p className="muted">What buyers want and where they drop off. Use it to guide agents and pricing.</p>
      </header>

      <motion.section className="panel" variants={fadeUp} initial="initial" animate="animate">
        <h2 className="panel__title">Buyer funnel</h2>
        <Funnel stages={data.funnel} />
      </motion.section>

      <div className="console__grid">
        <motion.section className="panel" variants={fadeUp} initial="initial" animate="animate">
          <h2 className="panel__title">Most saved homes</h2>
          {data.most_saved.length === 0 ? (
            <p className="muted">No saved homes yet.</p>
          ) : (
            <ol className="ranked">
              {data.most_saved.map((l) => (
                <li key={l.id}>
                  <Link to={`/listings/${l.id}`}>{l.title}</Link>
                  <span className="muted small">
                    {l.city} · {l.saves} save{l.saves === 1 ? "" : "s"} · {l.views} views
                  </span>
                </li>
              ))}
            </ol>
          )}
        </motion.section>
        <motion.section className="panel" variants={fadeUp} initial="initial" animate="animate">
          <h2 className="panel__title">Amenities buyers save</h2>
          <ul className="bars">
            {data.amenities.map((a) => (
              <li key={a.name}>
                <span>{a.name}</span>
                <span className="bars__track">
                  <motion.span className="bars__fill" initial={{ width: 0 }} animate={{ width: `${(a.saves / Math.max(1, data.amenities[0].saves)) * 100}%` }} />
                </span>
                <strong>{a.saves}</strong>
              </li>
            ))}
          </ul>
        </motion.section>
      </div>

      <motion.section className="panel" variants={stagger(0.03)} initial="initial" animate="animate">
        <h2 className="panel__title">Prices by area</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Area</th>
                <th>Type</th>
                <th>Listings</th>
                <th>Average</th>
                <th>Range</th>
              </tr>
            </thead>
            <tbody>
              {data.prices.map((p) => (
                <tr key={`${p.city}-${p.purpose}`}>
                  <td>{p.city}</td>
                  <td>{p.purpose === "rent" ? "Rent /mo" : "Sale"}</td>
                  <td>{p.count}</td>
                  <td>
                    <strong>{formatPriceShort(p.average)}</strong>
                  </td>
                  <td className="muted">
                    {formatPriceShort(p.low)} – {formatPriceShort(p.high)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </motion.section>
    </>
  );
}
